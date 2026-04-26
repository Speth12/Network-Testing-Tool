import { IpcMain } from 'electron';
import * as grpc from '@grpc/grpc-js';
import * as protoLoader from '@grpc/proto-loader';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { v4 as uuidv4 } from 'uuid';

interface GrpcConnection {
  stub: any;
  methods: string[];
  methodDefs: Record<string, any>;
}

const connections = new Map<string, GrpcConnection>();

// Simplified PLCnext ARP gRPC DataAccess proto (based on public PLCnext documentation)
const PLCNEXT_DATAACCESS_PROTO = `syntax = "proto3";
package Arp.Services.DataServices.Grpc;

service DataAccessService {
  rpc ReadSingle (ReadSingleRequest) returns (ReadSingleResponse);
  rpc WriteSingle (WriteSingleRequest) returns (WriteSingleResponse);
  rpc ReadMultiple (ReadMultipleRequest) returns (ReadMultipleResponse);
  rpc WriteMultiple (WriteMultipleRequest) returns (WriteMultipleResponse);
  rpc Subscribe (SubscribeRequest) returns (stream SubscribeResponse);
}

message ReadSingleRequest  { string portName = 1; }
message WriteSingleRequest { string portName = 1; VariantValue value = 2; }
message ReadMultipleRequest  { repeated string portNames = 1; }
message WriteMultipleRequest { repeated WriteSingleRequest items = 1; }
message SubscribeRequest { repeated string portNames = 1; uint32 intervalMs = 2; }

message ReadSingleResponse  { int32 returnCode = 1; VariantValue value = 2; }
message WriteSingleResponse { int32 returnCode = 1; }
message ReadMultipleResponse  { repeated ReadSingleResponse items = 1; }
message WriteMultipleResponse { repeated WriteSingleResponse items = 1; }
message SubscribeResponse { string portName = 1; VariantValue value = 2; string timestamp = 3; }

message VariantValue {
  oneof value {
    bool   boolValue   = 1;
    int32  int32Value  = 2;
    uint32 uint32Value = 3;
    int64  int64Value  = 4;
    uint64 uint64Value = 5;
    float  floatValue  = 6;
    double doubleValue = 7;
    string stringValue = 8;
    bytes  bytesValue  = 9;
  }
}
`;

// Minimal gRPC reflection proto for server reflection queries
const GRPC_HEALTH_PROTO = `syntax = "proto3";
package grpc.health.v1;

service Health {
  rpc Check(HealthCheckRequest) returns (HealthCheckResponse);
}

message HealthCheckRequest { string service = 1; }
message HealthCheckResponse {
  enum ServingStatus { UNKNOWN = 0; SERVING = 1; NOT_SERVING = 2; SERVICE_UNKNOWN = 3; }
  ServingStatus status = 1;
}
`;

function writeProtoToTemp(content: string, name: string): string {
  const filePath = path.join(os.tmpdir(), name);
  fs.writeFileSync(filePath, content, 'utf8');
  return filePath;
}

function loadProtoFile(filePath: string) {
  const packageDef = protoLoader.loadSync(filePath, {
    keepCase: true,
    longs: String,
    enums: String,
    defaults: true,
    oneofs: true,
  });
  return grpc.loadPackageDefinition(packageDef);
}

function extractServices(obj: any, prefix = ''): Array<{ packagePath: string; name: string; methods: string[] }> {
  const result: Array<{ packagePath: string; name: string; methods: string[] }> = [];
  for (const [key, val] of Object.entries(obj as Record<string, any>)) {
    if (val && typeof val === 'function' && (val as any).service) {
      result.push({
        packagePath: prefix,
        name: key,
        methods: Object.keys((val as any).service),
      });
    } else if (val && typeof val === 'object') {
      result.push(...extractServices(val, prefix ? `${prefix}.${key}` : key));
    }
  }
  return result;
}

function navigateToService(grpcObj: any, packagePath: string, serviceName: string): any {
  let obj = grpcObj;
  if (packagePath) {
    for (const part of packagePath.split('.')) {
      obj = obj[part];
      if (!obj) throw new Error(`Package part "${part}" not found`);
    }
  }
  const svc = obj[serviceName];
  if (!svc) throw new Error(`Service "${serviceName}" not found`);
  return svc;
}

export function setupGrpcHandlers(ipcMain: IpcMain) {

  // Load and parse a proto file — returns discovered services & methods
  ipcMain.handle('grpc:load-proto', async (_event, opts: {
    type: 'file' | 'plcnext-dataaccess' | 'grpc-health' | 'content';
    filePath?: string;
    protoContent?: string;
  }) => {
    let protoPath: string;
    let content: string;
    if (opts.type === 'plcnext-dataaccess') {
      content = PLCNEXT_DATAACCESS_PROTO;
      protoPath = writeProtoToTemp(content, 'plcnext_dataaccess.proto');
    } else if (opts.type === 'grpc-health') {
      content = GRPC_HEALTH_PROTO;
      protoPath = writeProtoToTemp(content, 'grpc_health.proto');
    } else if (opts.type === 'content' && opts.protoContent) {
      content = opts.protoContent;
      protoPath = writeProtoToTemp(content, 'custom_proto.proto');
    } else if (opts.filePath) {
      protoPath = opts.filePath;
      content = fs.readFileSync(opts.filePath, 'utf8');
    } else {
      throw new Error('Provide filePath, protoContent, or choose a built-in type');
    }

    const grpcObj = loadProtoFile(protoPath);
    const services = extractServices(grpcObj);
    return { services, protoPath, protoContent: content };
  });

  // Connect to a gRPC service
  ipcMain.handle('grpc:connect', async (_event, config: {
    host: string;
    port: number;
    protoPath: string;
    packagePath: string;
    serviceName: string;
    ssl: boolean;
    metadata?: Record<string, string>;
  }) => {
    const grpcObj = loadProtoFile(config.protoPath);
    const ServiceClass = navigateToService(grpcObj, config.packagePath, config.serviceName);

    const credentials = config.ssl
      ? grpc.credentials.createSsl(null, null, null, { checkServerIdentity: () => undefined })
      : grpc.credentials.createInsecure();

    const stub = new ServiceClass(`${config.host}:${config.port}`, credentials, {
      'grpc.keepalive_time_ms': 30000,
      'grpc.keepalive_timeout_ms': 5000,
    });

    // Verify connectivity
    await new Promise<void>((resolve, reject) => {
      const deadline = new Date(Date.now() + 5000);
      stub.waitForReady(deadline, (err?: Error) => {
        if (err) reject(new Error(`Cannot reach ${config.host}:${config.port}: ${err.message}`));
        else resolve();
      });
    });

    const connectionId = uuidv4();
    const methods = Object.keys(ServiceClass.service || {});
    const methodDefs: Record<string, any> = {};
    for (const m of methods) {
      methodDefs[m] = (ServiceClass.service as any)[m];
    }
    connections.set(connectionId, { stub, methods, methodDefs });

    return { connectionId, methods, methodDefs };
  });

  // Unary RPC call
  ipcMain.handle('grpc:call', async (_event, connectionId: string, method: string, request: any, metadataObj?: Record<string, string>) => {
    const conn = connections.get(connectionId);
    if (!conn) throw new Error('Not connected');
    if (typeof conn.stub[method] !== 'function') throw new Error(`Method "${method}" not found`);

    const meta = new grpc.Metadata();
    if (metadataObj) {
      for (const [k, v] of Object.entries(metadataObj)) meta.add(k, v);
    }

    const deadline = new Date(Date.now() + 15000);

    return new Promise((resolve, reject) => {
      conn.stub[method](request, meta, { deadline }, (err: grpc.ServiceError | null, resp: any) => {
        if (err) {
          reject(new Error(`[${grpc.status[err.code]}] ${err.details || err.message}`));
        } else {
          resolve(resp);
        }
      });
    });
  });

  // Disconnect
  ipcMain.handle('grpc:disconnect', async (_event, connectionId: string) => {
    const conn = connections.get(connectionId);
    if (conn) {
      conn.stub.close();
      connections.delete(connectionId);
    }
    return { success: true };
  });

  // Raw call with JSON body text (for the UI "raw" mode)
  ipcMain.handle('grpc:call-raw', async (_event, connectionId: string, method: string, requestJson: string, metadataObj?: Record<string, string>) => {
    let request: any;
    try {
      request = JSON.parse(requestJson);
    } catch {
      throw new Error('Invalid JSON request body');
    }
    const meta: Record<string, string> = metadataObj || {};
    return ipcMain.emit('grpc:call', null as any, connectionId, method, request, meta);
  });
}
