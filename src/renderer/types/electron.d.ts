export {};

declare global {
  interface Window {
    electronAPI: {
      network: {
        scanSubnet: (subnet: string) => Promise<ScanResult[]>;
        getInterfaces: () => Promise<NetworkInterface[]>;
        ping: (host: string) => Promise<{ alive: boolean; time?: number }>;
        portScan: (host: string, ports: number[]) => Promise<PortScanResult[]>;
      };

      modbus: {
        connect: (config: ModbusConfig) => Promise<{ connectionId: string }>;
        disconnect: (connectionId: string) => Promise<void>;
        readCoils: (connectionId: string, address: number, count: number) => Promise<ModbusReadResult>;
        readDiscreteInputs: (connectionId: string, address: number, count: number) => Promise<ModbusReadResult>;
        readHoldingRegisters: (connectionId: string, address: number, count: number) => Promise<ModbusReadResult>;
        readInputRegisters: (connectionId: string, address: number, count: number) => Promise<ModbusReadResult>;
        writeSingleCoil: (connectionId: string, address: number, value: boolean) => Promise<{ success: boolean }>;
        writeSingleRegister: (connectionId: string, address: number, value: number) => Promise<{ success: boolean }>;
        writeMultipleCoils: (connectionId: string, address: number, values: boolean[]) => Promise<{ success: boolean }>;
        writeMultipleRegisters: (connectionId: string, address: number, values: number[]) => Promise<{ success: boolean }>;
        scanSlaves: (config: ModbusScanConfig) => Promise<ModbusScanResult[]>;
      };

      modbusSimulator: {
        start: (config: SimulatorConfig) => Promise<{ simulatorId: string }>;
        stop: (simulatorId: string) => Promise<void>;
        setRegisterValue: (simulatorId: string, type: string, address: number, value: number) => Promise<void>;
        getStatus: (simulatorId: string) => Promise<any>;
      };

      opcua: {
        discover: (endpointUrl: string) => Promise<OpcuaEndpoint[]>;
        connect: (config: OpcuaConfig) => Promise<{ sessionId: string; serverInfo: any }>;
        disconnect: (sessionId: string) => Promise<void>;
        browse: (sessionId: string, nodeId: string) => Promise<OpcuaNode[]>;
        read: (sessionId: string, nodeIds: string[]) => Promise<OpcuaValue[]>;
        write: (sessionId: string, nodeId: string, value: any) => Promise<{ success: boolean; statusCode: string }>;
        subscribe: (sessionId: string, nodeIds: string[], interval: number) => Promise<{ subscriptionId: string }>;
        unsubscribe: (sessionId: string, subscriptionId: string) => Promise<void>;
      };

      rest: {
        send: (request: RestRequest) => Promise<RestResponse>;
        cancelRequest: (requestId: string) => Promise<{ cancelled: boolean }>;
      };

      mqtt: {
        connect: (config: MqttConfig) => Promise<{ connectionId: string }>;
        disconnect: (connectionId: string) => Promise<void>;
        subscribe: (connectionId: string, topic: string, qos?: 0 | 1 | 2) => Promise<{ success: boolean }>;
        unsubscribe: (connectionId: string, topic: string) => Promise<{ success: boolean }>;
        publish: (connectionId: string, topic: string, payload: string, options?: any) => Promise<{ success: boolean }>;
        getSubscriptions: (connectionId: string) => Promise<string[]>;
      };

      grpc: {
        loadProto: (opts: { protoContent: string; packageName?: string }) => Promise<{ services: GrpcService[] }>;
        connect: (config: GrpcConnectConfig) => Promise<{ connectionId: string }>;
        call: (connectionId: string, method: string, request: any, metadata?: Record<string, string>) => Promise<any>;
        disconnect: (connectionId: string) => Promise<void>;
      };

      raw: {
        httpsRequest: (opts: RawHttpsRequest) => Promise<RawHttpsResponse>;
        tlsProbe: (opts: { host: string; port: number; timeout?: number }) => Promise<TlsProbeResult>;
        udpSend: (opts: UdpSendOpts) => Promise<UdpSendResult>;
        tcpSend: (opts: TcpSendOpts) => Promise<TcpSendResult>;
      };

      db: {
        saveDevice: (device: Device) => Promise<{ id: string }>;
        getDevices: (filter?: DeviceFilter) => Promise<Device[]>;
        deleteDevice: (deviceId: string) => Promise<{ success: boolean }>;
        saveProject: (project: Project) => Promise<{ id: string }>;
        loadProject: (projectId: string) => Promise<Project>;
        getProjects: () => Promise<ProjectSummary[]>;
        exportData: (format: 'json' | 'csv', data: any) => Promise<string>;
      };

      on: (channel: string, callback: (...args: any[]) => void) => void;
      off: (channel: string) => void;
    };
  }
}

// Network types
interface NetworkInterface {
  name: string;
  address: string;
  netmask: string;
  mac: string;
  family: string;
}

interface ScanResult {
  ip: string;
  mac?: string;
  hostname?: string;
  manufacturer?: string;
  responseTime?: number;
}

interface PortScanResult {
  port: number;
  open: boolean;
  service?: string;
  responseTime?: number;
}

// Modbus types
interface ModbusConfig {
  type: 'tcp' | 'rtu';
  host?: string;
  port?: number;
  serialPort?: string;
  baudRate?: number;
  slaveId: number;
}

interface ModbusScanConfig extends Omit<ModbusConfig, 'slaveId'> {
  startAddress: number;
  endAddress: number;
}

interface ModbusReadResult {
  data: number[] | boolean[];
  buffer: number[];
}

interface ModbusScanResult {
  slaveId: number;
  responding: boolean;
  deviceInfo?: any;
}

interface SimulatorConfig {
  type: 'tcp' | 'rtu';
  port?: number;
  serialPort?: string;
  slaveId: number;
  coils?: Record<number, boolean>;
  discreteInputs?: Record<number, boolean>;
  holdingRegisters?: Record<number, number>;
  inputRegisters?: Record<number, number>;
}

// OPC UA types
interface OpcuaConfig {
  endpointUrl: string;
  securityMode?: 'None' | 'Sign' | 'SignAndEncrypt';
  securityPolicy?: string;
  username?: string;
  password?: string;
}

interface OpcuaEndpoint {
  endpointUrl: string;
  securityMode: string;
  securityPolicy: string;
  serverCertificate?: string;
}

interface OpcuaNode {
  nodeId: string;
  browseName: string;
  displayName: string;
  nodeClass: number;
  typeDefinition?: string;
}

interface OpcuaValue {
  nodeId: string;
  value: any;
  dataType?: string;
  statusCode?: string;
  sourceTimestamp?: string;
  serverTimestamp?: string;
}

// REST types
interface RestRequest {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  url: string;
  headers?: Record<string, string>;
  body?: any;
  skipTls?: boolean;
  auth?: {
    type: 'none' | 'basic' | 'bearer' | 'apikey';
    username?: string;
    password?: string;
    token?: string;
    key?: string;
    value?: string;
    addTo?: 'header' | 'query';
  };
  timeout?: number;
}

interface RestResponse {
  status: number;
  statusText: string;
  headers: Record<string, string>;
  data: any;
}

// Database types
interface Device {
  id?: string;
  name: string;
  type: string;
  ipAddress?: string;
  macAddress?: string;
  manufacturer?: string;
  model?: string;
  protocol?: string;
  lastSeen?: Date;
  notes?: string;
  metadata?: Record<string, any>;
  createdAt?: Date;
  updatedAt?: Date;
}

interface DeviceFilter {
  type?: string;
  protocol?: string;
  subnet?: string;
}

interface Project {
  id?: string;
  name: string;
  description?: string;
  devices: Device[];
  modbusConfigs?: ModbusConfig[];
  opcuaConfigs?: OpcuaConfig[];
  restCollections?: any[];
  createdAt?: Date;
  updatedAt?: Date;
}

interface ProjectSummary {
  id: string;
  name: string;
  description?: string;
  createdAt: Date;
  updatedAt: Date;
}

// MQTT types
interface MqttConfig {
  host: string;
  port: number;
  clientId?: string;
  username?: string;
  password?: string;
  useTls?: boolean;
  version?: 3 | 4 | 5;
  keepalive?: number;
  clean?: boolean;
}

// gRPC types
interface GrpcService {
  name: string;
  methods: GrpcMethod[];
}

interface GrpcMethod {
  name: string;
  requestType: string;
  responseType: string;
  clientStreaming: boolean;
  serverStreaming: boolean;
}

interface GrpcConnectConfig {
  host: string;
  port: number;
  useTls?: boolean;
}

// Raw protocol types
interface RawHttpsRequest {
  url: string;
  method: string;
  headers?: Record<string, string>;
  body?: string;
  rejectUnauthorized?: boolean;
  timeout?: number;
}

interface RawHttpsResponse {
  status: number;
  statusText: string;
  headers: Record<string, string | string[]>;
  body: string;
  timingMs: number;
  tlsInfo?: {
    protocol: string;
    cipher: string;
    authorized: boolean;
    authorizationError?: string;
    certificate: {
      subject: Record<string, string>;
      issuer: Record<string, string>;
      validFrom: string;
      validTo: string;
      fingerprint: string;
      serialNumber: string;
      altNames?: string[];
    };
  };
}

interface TlsProbeResult {
  connected: boolean;
  error?: string;
  protocol?: string;
  cipher?: string;
  authorized?: boolean;
  authorizationError?: string;
  certificate?: {
    subject: Record<string, string>;
    issuer: Record<string, string>;
    validFrom: string;
    validTo: string;
    fingerprint: string;
    serialNumber: string;
    altNames?: string[];
    daysUntilExpiry: number;
  };
}

interface UdpSendOpts {
  host: string;
  port: number;
  payload: string;
  format: 'text' | 'hex';
  waitMs?: number;
  listenPort?: number;
}

interface UdpSendResult {
  sent: boolean;
  bytesSent: number;
  error?: string;
  response?: { payload: string; payloadHex: string; from: string; port: number; timestamp: string };
}

interface TcpSendOpts {
  host: string;
  port: number;
  payload: string;
  format: 'text' | 'hex';
  waitMs?: number;
  timeout?: number;
}

interface TcpSendResult {
  sent: boolean;
  bytesSent: number;
  error?: string;
  response?: { payload: string; payloadHex: string; timestamp: string };
}
