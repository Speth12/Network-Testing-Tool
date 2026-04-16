import React, { useState } from 'react';
import {
  Link,
  Unlink,
  Play,
  RefreshCw,
  Upload,
  ChevronDown,
  ChevronRight,
  Server,
} from 'lucide-react';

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

interface GrpcResponse {
  success: boolean;
  data?: any;
  error?: string;
  durationMs?: number;
}

const PLCNEXT_PRESET_PROTO = `syntax = "proto3";
package Arp.Plc.DataAccess.Services.Grpc;

service DataAccessService {
  rpc ReadSingle (ReadSingleRequest) returns (ReadSingleResponse);
  rpc WriteSingle (WriteSingleRequest) returns (WriteSingleResponse);
  rpc ReadMultiple (ReadMultipleRequest) returns (ReadMultipleResponse);
  rpc WriteMultiple (WriteMultipleRequest) returns (WriteMultipleResponse);
}

message ReadSingleRequest {
  string portName = 1;
}
message ReadSingleResponse {
  IDataAccessValueDto value = 1;
}
message WriteSingleRequest {
  string portName = 1;
  IDataAccessValueDto value = 2;
}
message WriteSingleResponse {
  DataAccessError error = 1;
}
message ReadMultipleRequest {
  repeated string portNames = 1;
}
message ReadMultipleResponse {
  repeated PortNameValuePair values = 1;
}
message WriteMultipleRequest {
  repeated PortNameValuePair values = 1;
}
message WriteMultipleResponse {
  repeated PortNameErrorPair results = 1;
}
message IDataAccessValueDto {
  DataAccessError error = 1;
  int32 arraySize = 2;
  DataAccessValueType value = 3;
}
message PortNameValuePair {
  string portName = 1;
  IDataAccessValueDto value = 2;
}
message PortNameErrorPair {
  string portName = 1;
  DataAccessError error = 2;
}
enum DataAccessError {
  None = 0;
  InvalidAddress = 1;
  NetworkError = 2;
  AccessDenied = 3;
  TypeMismatch = 4;
}
message DataAccessValueType {
  oneof value {
    bool boolValue = 1;
    int32 int8Value = 2;
    uint32 uint8Value = 3;
    int32 int16Value = 4;
    uint32 uint16Value = 5;
    int32 int32Value = 6;
    uint32 uint32Value = 7;
    int64 int64Value = 8;
    uint64 uint64Value = 9;
    float floatValue = 10;
    double doubleValue = 11;
    string stringValue = 12;
  }
}`;

const PLCNEXT_PRESETS: Record<string, { method: string; request: string }> = {
  'ReadSingle — GDS variable': {
    method: 'ReadSingle',
    request: JSON.stringify({ portName: 'Arp.Plc.Eclr/testvar' }, null, 2),
  },
  'WriteSingle — boolean true': {
    method: 'WriteSingle',
    request: JSON.stringify(
      {
        portName: 'Arp.Plc.Eclr/myBool',
        value: { error: 0, arraySize: 0, value: { boolValue: true } },
      },
      null,
      2
    ),
  },
  'ReadMultiple — several vars': {
    method: 'ReadMultiple',
    request: JSON.stringify(
      { portNames: ['Arp.Plc.Eclr/var1', 'Arp.Plc.Eclr/var2'] },
      null,
      2
    ),
  },
};

function GrpcClientPage() {
  // Connection
  const [host, setHost] = useState('192.168.1.10');
  const [port, setPort] = useState('41100');
  const [useTls, setUseTls] = useState(false);
  const [connectionId, setConnectionId] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [connectionError, setConnectionError] = useState<string | null>(null);

  // Proto
  const [protoContent, setProtoContent] = useState(PLCNEXT_PRESET_PROTO);
  const [services, setServices] = useState<GrpcService[]>([]);
  const [protoLoaded, setProtoLoaded] = useState(false);
  const [isLoadingProto, setIsLoadingProto] = useState(false);
  const [protoError, setProtoError] = useState<string | null>(null);
  const [expandedServices, setExpandedServices] = useState<Set<string>>(new Set());

  // Call
  const [selectedService, setSelectedService] = useState('');
  const [selectedMethod, setSelectedMethod] = useState('');
  const [requestJson, setRequestJson] = useState('{\n  \n}');
  const [metadata, setMetadata] = useState('');
  const [response, setResponse] = useState<GrpcResponse | null>(null);
  const [isCalling, setIsCalling] = useState(false);

  const isConnected = connectionId !== null;

  const handleLoadProto = async () => {
    setIsLoadingProto(true);
    setProtoError(null);
    try {
      const result = await (window as any).electronAPI.grpc.loadProto({
        protoContent,
        packageName: 'Arp.Plc.DataAccess.Services.Grpc',
      });
      setServices(result.services || []);
      setProtoLoaded(true);
      if (result.services?.length > 0) {
        setSelectedService(result.services[0].name);
        if (result.services[0].methods?.length > 0) {
          setSelectedMethod(result.services[0].methods[0].name);
        }
      }
    } catch (err: any) {
      setProtoError(err.message || 'Failed to load proto');
    } finally {
      setIsLoadingProto(false);
    }
  };

  const handleConnect = async () => {
    setIsConnecting(true);
    setConnectionError(null);
    try {
      const result = await (window as any).electronAPI.grpc.connect({
        host,
        port: parseInt(port),
        useTls,
      });
      setConnectionId(result.connectionId);
    } catch (err: any) {
      setConnectionError(err.message || 'Connection failed');
    } finally {
      setIsConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    if (connectionId) {
      try {
        await (window as any).electronAPI.grpc.disconnect(connectionId);
      } catch {}
      setConnectionId(null);
    }
  };

  const handleCall = async () => {
    if (!connectionId || !selectedService || !selectedMethod) return;
    setIsCalling(true);
    setResponse(null);
    const t0 = Date.now();
    try {
      let req: any = {};
      try {
        req = JSON.parse(requestJson);
      } catch {
        setResponse({ success: false, error: 'Invalid JSON in request body' });
        setIsCalling(false);
        return;
      }

      let meta: Record<string, string> | undefined;
      if (metadata.trim()) {
        try {
          meta = JSON.parse(metadata);
        } catch {
          meta = undefined;
        }
      }

      const res = await (window as any).electronAPI.grpc.call(
        connectionId,
        `${selectedService}/${selectedMethod}`,
        req,
        meta
      );
      setResponse({ success: true, data: res, durationMs: Date.now() - t0 });
    } catch (err: any) {
      setResponse({ success: false, error: err.message, durationMs: Date.now() - t0 });
    } finally {
      setIsCalling(false);
    }
  };

  const applyPreset = (key: string) => {
    const preset = PLCNEXT_PRESETS[key];
    if (preset) {
      setSelectedMethod(preset.method);
      setRequestJson(preset.request);
    }
  };

  const toggleService = (name: string) => {
    setExpandedServices((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  };

  const currentMethods =
    services.find((s) => s.name === selectedService)?.methods || [];

  return (
    <div className="p-6 space-y-6">
      {/* Connection + Proto Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Connection */}
        <div className="card p-4 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-medium text-gray-300">gRPC Connection</h3>
            <div className="flex items-center gap-2">
              <span className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-500' : 'bg-gray-500'}`} />
              <span className="text-xs text-gray-400">{isConnected ? 'Connected' : 'Disconnected'}</span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="block text-xs text-gray-400 mb-1">Host</label>
              <input
                type="text"
                value={host}
                onChange={(e) => setHost(e.target.value)}
                placeholder="192.168.1.10"
                className="w-full"
                disabled={isConnected}
              />
            </div>
            <div>
              <label className="block text-xs text-gray-400 mb-1">Port</label>
              <input
                type="number"
                value={port}
                onChange={(e) => setPort(e.target.value)}
                className="w-full"
                disabled={isConnected}
              />
            </div>
          </div>

          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={useTls}
                onChange={(e) => setUseTls(e.target.checked)}
                disabled={isConnected}
                className="w-4 h-4"
              />
              <span className="text-sm text-gray-300">Use TLS</span>
            </label>
            <span className="text-xs text-gray-500">
              (PLCnext default: no TLS on port 41100)
            </span>
          </div>

          {!isConnected ? (
            <button
              onClick={handleConnect}
              disabled={isConnecting || !protoLoaded}
              className="btn btn-primary flex items-center gap-2"
            >
              {isConnecting ? <RefreshCw size={16} className="animate-spin" /> : <Link size={16} />}
              {isConnecting ? 'Connecting...' : 'Connect'}
            </button>
          ) : (
            <button onClick={handleDisconnect} className="btn btn-danger flex items-center gap-2">
              <Unlink size={16} />
              Disconnect
            </button>
          )}

          {connectionError && (
            <div className="p-2 bg-red-900/30 border border-red-800 rounded text-sm text-red-400">
              {connectionError}
            </div>
          )}

          {/* PLCnext info */}
          <div className="p-3 bg-blue-900/20 border border-blue-800/40 rounded text-xs text-blue-300 space-y-1">
            <div className="flex items-center gap-1 font-medium mb-1">
              <Server size={12} /> PLCnext Quick Reference
            </div>
            <div>Default gRPC port: <span className="font-mono">41100</span></div>
            <div>GDS path format: <span className="font-mono">Arp.Plc.Eclr/variableName</span></div>
            <div>Component path: <span className="font-mono">ComponentName/ProgramName.VarName</span></div>
          </div>
        </div>

        {/* Proto Definition */}
        <div className="card p-4 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-medium text-gray-300">Proto Definition</h3>
            {protoLoaded && (
              <span className="text-xs text-green-400 flex items-center gap-1">
                ✓ Loaded — {services.length} service(s)
              </span>
            )}
          </div>

          <textarea
            value={protoContent}
            onChange={(e) => { setProtoContent(e.target.value); setProtoLoaded(false); }}
            rows={10}
            className="w-full font-mono text-xs bg-gray-800 border border-gray-700 rounded p-2 text-gray-300 resize-none"
            spellCheck={false}
          />

          <div className="flex items-center gap-2">
            <button
              onClick={handleLoadProto}
              disabled={isLoadingProto}
              className="btn btn-primary flex items-center gap-2"
            >
              {isLoadingProto ? (
                <RefreshCw size={16} className="animate-spin" />
              ) : (
                <Upload size={16} />
              )}
              Load Proto
            </button>
            <button
              onClick={() => setProtoContent(PLCNEXT_PRESET_PROTO)}
              className="btn btn-secondary text-xs"
            >
              Reset to PLCnext
            </button>
          </div>

          {protoError && (
            <div className="p-2 bg-red-900/30 border border-red-800 rounded text-sm text-red-400">
              {protoError}
            </div>
          )}

          {/* Service tree */}
          {services.length > 0 && (
            <div className="border border-gray-700 rounded overflow-hidden">
              {services.map((svc) => (
                <div key={svc.name}>
                  <button
                    onClick={() => toggleService(svc.name)}
                    className="w-full flex items-center gap-2 p-2 bg-gray-800 hover:bg-gray-700 text-left text-xs font-medium text-gray-300"
                  >
                    {expandedServices.has(svc.name) ? (
                      <ChevronDown size={12} />
                    ) : (
                      <ChevronRight size={12} />
                    )}
                    {svc.name}
                    <span className="text-gray-500 ml-auto">{svc.methods.length} methods</span>
                  </button>
                  {expandedServices.has(svc.name) && (
                    <div className="bg-gray-900 divide-y divide-gray-800">
                      {svc.methods.map((m) => (
                        <button
                          key={m.name}
                          onClick={() => {
                            setSelectedService(svc.name);
                            setSelectedMethod(m.name);
                          }}
                          className={`w-full text-left p-2 pl-8 text-xs hover:bg-gray-800 ${
                            selectedService === svc.name && selectedMethod === m.name
                              ? 'bg-blue-900/30 text-blue-300'
                              : 'text-gray-400'
                          }`}
                        >
                          <span className="font-medium">{m.name}</span>
                          <span className="text-gray-600 ml-2">
                            ({m.requestType}) → {m.responseType}
                          </span>
                          {(m.clientStreaming || m.serverStreaming) && (
                            <span className="ml-2 text-purple-400">streaming</span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Request / Response */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Request */}
        <div className="card p-4 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-medium text-gray-300">Request</h3>
            {/* Presets */}
            <select
              className="text-xs"
              value=""
              onChange={(e) => { if (e.target.value) applyPreset(e.target.value); }}
            >
              <option value="">PLCnext Presets…</option>
              {Object.keys(PLCNEXT_PRESETS).map((k) => (
                <option key={k} value={k}>{k}</option>
              ))}
            </select>
          </div>

          {/* Method selector */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-gray-400 mb-1">Service</label>
              <select
                value={selectedService}
                onChange={(e) => {
                  setSelectedService(e.target.value);
                  const svc = services.find((s) => s.name === e.target.value);
                  if (svc?.methods.length) setSelectedMethod(svc.methods[0].name);
                }}
                className="w-full text-sm"
              >
                <option value="">— select service —</option>
                {services.map((s) => (
                  <option key={s.name} value={s.name}>{s.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-gray-400 mb-1">Method</label>
              <select
                value={selectedMethod}
                onChange={(e) => setSelectedMethod(e.target.value)}
                className="w-full text-sm"
              >
                <option value="">— select method —</option>
                {currentMethods.map((m) => (
                  <option key={m.name} value={m.name}>{m.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs text-gray-400 mb-1">Request Body (JSON)</label>
            <textarea
              value={requestJson}
              onChange={(e) => setRequestJson(e.target.value)}
              rows={8}
              className="w-full font-mono text-xs bg-gray-800 border border-gray-700 rounded p-2 text-gray-300 resize-none"
              spellCheck={false}
            />
          </div>

          <details>
            <summary className="text-xs text-gray-500 cursor-pointer hover:text-gray-300">
              Metadata (optional JSON object)
            </summary>
            <textarea
              value={metadata}
              onChange={(e) => setMetadata(e.target.value)}
              rows={3}
              placeholder='{ "authorization": "Bearer token..." }'
              className="w-full font-mono text-xs bg-gray-800 border border-gray-700 rounded p-2 text-gray-300 resize-none mt-2"
              spellCheck={false}
            />
          </details>

          <button
            onClick={handleCall}
            disabled={isCalling || !isConnected || !selectedService || !selectedMethod}
            className="btn btn-primary flex items-center gap-2"
          >
            {isCalling ? <RefreshCw size={16} className="animate-spin" /> : <Play size={16} />}
            {isCalling ? 'Calling...' : 'Send'}
          </button>

          {!isConnected && (
            <p className="text-xs text-gray-500">Load proto and connect first.</p>
          )}
        </div>

        {/* Response */}
        <div className="card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-medium text-gray-300">Response</h3>
            {response && (
              <div className="flex items-center gap-3 text-xs">
                <span
                  className={`px-2 py-0.5 rounded font-medium ${
                    response.success
                      ? 'bg-green-900/40 text-green-400'
                      : 'bg-red-900/40 text-red-400'
                  }`}
                >
                  {response.success ? 'OK' : 'ERROR'}
                </span>
                {response.durationMs !== undefined && (
                  <span className="text-gray-500">{response.durationMs}ms</span>
                )}
              </div>
            )}
          </div>

          {response ? (
            response.success ? (
              <pre className="text-xs font-mono text-green-300 bg-gray-800 border border-gray-700 rounded p-3 overflow-auto max-h-96 whitespace-pre-wrap">
                {JSON.stringify(response.data, null, 2)}
              </pre>
            ) : (
              <div className="space-y-2">
                <div className="p-3 bg-red-900/30 border border-red-800 rounded text-sm text-red-400">
                  {response.error}
                </div>
                <div className="text-xs text-gray-500 p-2 bg-gray-800 rounded">
                  <p className="font-medium text-gray-400 mb-1">Common PLCnext errors:</p>
                  <ul className="space-y-1 list-disc ml-4">
                    <li><span className="font-mono">UNAVAILABLE</span> — gRPC service not running or wrong port</li>
                    <li><span className="font-mono">UNIMPLEMENTED</span> — method not in proto or wrong package</li>
                    <li><span className="font-mono">NOT_FOUND</span> — GDS variable path does not exist</li>
                    <li><span className="font-mono">PERMISSION_DENIED</span> — check PLCnext user roles</li>
                    <li><span className="font-mono">InvalidAddress</span> — variable path format wrong (use <span className="font-mono">Arp.Plc.Eclr/varName</span>)</li>
                  </ul>
                </div>
              </div>
            )
          ) : (
            <div className="p-8 text-center text-gray-500 text-sm">
              {isCalling ? (
                <div className="flex flex-col items-center gap-2">
                  <RefreshCw size={24} className="animate-spin" />
                  <span>Waiting for response...</span>
                </div>
              ) : (
                'Response will appear here'
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default GrpcClientPage;
