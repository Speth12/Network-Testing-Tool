import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useConnectionStore } from '../stores/connectionStore';
import {
  Link,
  Unlink,
  Play,
  RefreshCw,
  Upload,
  ChevronDown,
  ChevronRight,
  Server,
  Copy,
} from 'lucide-react';

interface GrpcService {
  packagePath: string;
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

const WRITE_INT_EXAMPLE = `{
  "portName": "Arp.Plc.Eclr/MainInstance.iTotal",
  "value": {
    "error": 0,
    "arraySize": 0,
    "value": { "int16Value": 42 }
  }
}`;

function GrpcClientPage() {
  const storeGrpc = useConnectionStore((s) => s.grpc);
  const setStoreGrpc = useConnectionStore((s) => s.setGrpc);
  const location = useLocation();

  // Connection
  const [host, setHost] = useState(storeGrpc.host || '192.168.1.10');
  const [port, setPort] = useState(storeGrpc.port ? String(storeGrpc.port) : '41100');
  const [useTls, setUseTls] = useState(false);

  useEffect(() => {
    const state = location.state as any;
    if (state?.host) setHost(state.host);
  }, []);

  useEffect(() => {
    setStoreGrpc({ host, port: parseInt(port) || 41100 });
  }, [host, port]);
  const [connectionId, setConnectionId] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [connectionError, setConnectionError] = useState<string | null>(null);

  // Proto
  const [protoContent, setProtoContent] = useState(PLCNEXT_PRESET_PROTO);
  const [protoPath, setProtoPath] = useState<string | null>(null);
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

  // Guide state
  const [showGuide, setShowGuide] = useState(true);
  const [copiedExample, setCopiedExample] = useState(false);

  const isConnected = connectionId !== null;

  const handleLoadProto = async () => {
    setIsLoadingProto(true);
    setProtoError(null);
    try {
      const result = await (window as any).electronAPI.grpc.loadProto({
        type: 'content',
        protoContent,
      });
      setProtoPath(result.protoPath);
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
    if (!protoPath) {
      setConnectionError('Load the Proto definition first before connecting.');
      return;
    }
    const svc = services.find((s) => s.name === selectedService) ?? services[0];
    if (!svc) {
      setConnectionError('No service selected. Load the Proto first.');
      return;
    }
    setIsConnecting(true);
    setConnectionError(null);
    try {
      const result = await (window as any).electronAPI.grpc.connect({
        host,
        port: parseInt(port),
        protoPath,
        packagePath: svc.packagePath,
        serviceName: svc.name,
        ssl: useTls,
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

  const handleCopyExample = () => {
    navigator.clipboard.writeText(WRITE_INT_EXAMPLE);
    setCopiedExample(true);
    setTimeout(() => setCopiedExample(false), 2000);
  };

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* ── Guide Panel ── */}
      <div className="flex-shrink-0 border-b border-gray-800">
        {/* Header bar — always visible */}
        <button
          onClick={() => setShowGuide((v) => !v)}
          className="w-full flex items-center gap-2 px-4 py-2 bg-blue-900/30 border-b border-blue-700/50 hover:bg-blue-900/40 transition-colors text-left"
        >
          <span className="text-sm">📖</span>
          <span className="text-sm font-medium text-blue-300">
            PLCnext gRPC Setup Guide
          </span>
          <span className="text-xs text-blue-400 ml-1">— click to {showGuide ? 'collapse' : 'expand'}</span>
          <span className="ml-auto text-blue-400">
            {showGuide ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </span>
        </button>

        {showGuide && (
          <div className="overflow-y-auto max-h-96 bg-gray-900/60 px-4 py-3 space-y-4">
            {/* Step 1 */}
            <div className="flex gap-3">
              <div className="flex-shrink-0 bg-blue-600 text-white w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold">1</div>
              <div>
                <p className="text-sm font-medium text-gray-200 mb-1">What is PLCnext gRPC?</p>
                <p className="text-xs text-gray-400">
                  gRPC is a high-performance communication protocol built into PLCnext firmware 2021.6 and newer.
                  It allows you to read and write GDS variables with low latency over port{' '}
                  <span className="font-mono bg-gray-800 px-1 rounded text-blue-300 text-xs">41100</span>.
                </p>
              </div>
            </div>

            {/* Step 2 */}
            <div className="flex gap-3">
              <div className="flex-shrink-0 bg-blue-600 text-white w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold">2</div>
              <div>
                <p className="text-sm font-medium text-gray-200 mb-1">Requirements</p>
                <ul className="text-xs text-gray-400 space-y-0.5 list-disc ml-4">
                  <li>PLCnext firmware 2021.6 or newer (AXC F 2152, AXC F 3152, etc.)</li>
                  <li>Port <span className="font-mono bg-gray-800 px-1 rounded text-blue-300 text-xs">41100</span> must be reachable from your PC (check firewall)</li>
                  <li>No TLS required for local testing (leave TLS unchecked)</li>
                </ul>
              </div>
            </div>

            {/* Step 3 */}
            <div className="flex gap-3">
              <div className="flex-shrink-0 bg-blue-600 text-white w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold">3</div>
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <p className="text-sm font-medium text-gray-200">PLCnext Engineer Setup</p>
                  <span className="bg-orange-600/80 text-white text-xs px-2 py-0.5 rounded">PLCnext Engineer</span>
                </div>
                <ul className="text-xs text-gray-400 space-y-1 list-disc ml-4 mb-2">
                  <li>Variables must be published to the GDS as ports. Declare them as <span className="font-mono bg-gray-800 px-1 rounded text-blue-300 text-xs">OUT</span> or <span className="font-mono bg-gray-800 px-1 rounded text-blue-300 text-xs">IN/OUT</span> in your IEC program block.</li>
                  <li>In PLCnext Engineer: open your program, select a variable, set Usage = <span className="font-mono bg-gray-800 px-1 rounded text-blue-300 text-xs">OUT</span> (readable) or <span className="font-mono bg-gray-800 px-1 rounded text-blue-300 text-xs">IN/OUT</span> (read + write).</li>
                  <li>
                    The GDS path format is:{' '}
                    <span className="font-mono bg-gray-800 px-1 rounded text-blue-300 text-xs">Arp.Plc.Eclr/ProgramInstanceName.VariableName</span>
                  </li>
                  <li>
                    Example: if your program instance is named <span className="font-mono bg-gray-800 px-1 rounded text-blue-300 text-xs">MainInstance</span> and your variable is <span className="font-mono bg-gray-800 px-1 rounded text-blue-300 text-xs">xOutput</span>, the path is{' '}
                    <span className="font-mono bg-gray-800 px-1 rounded text-blue-300 text-xs">Arp.Plc.Eclr/MainInstance.xOutput</span>
                  </li>
                </ul>
                <div className="bg-amber-900/30 border border-amber-700/50 rounded px-3 py-2 text-xs text-amber-300">
                  ⚠ If you get <span className="font-mono">InvalidAddress</span>, double-check the program instance name in PLCnext Engineer → Programmable Components tab.
                </div>
              </div>
            </div>

            {/* Step 4 */}
            <div className="flex gap-3">
              <div className="flex-shrink-0 bg-blue-600 text-white w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold">4</div>
              <div>
                <p className="text-sm font-medium text-gray-200 mb-1">Load the Proto Definition</p>
                <p className="text-xs text-gray-400 mb-2">
                  The proto file defines the gRPC service interface. The PLCnext DataAccess proto is already pre-loaded.
                </p>
                <div className="bg-green-900/30 border border-green-700/50 rounded px-3 py-2 text-xs text-green-300 mb-1">
                  ✓ The correct PLCnext DataAccess proto is pre-loaded. Just click 'Load Proto' on the right panel.
                </div>
                <p className="text-xs text-blue-400 font-medium">→ Click the 'Load Proto' button now →</p>
              </div>
            </div>

            {/* Step 5 */}
            <div className="flex gap-3">
              <div className="flex-shrink-0 bg-blue-600 text-white w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold">5</div>
              <div>
                <p className="text-sm font-medium text-gray-200 mb-1">Connect to the PLC</p>
                <ul className="text-xs text-gray-400 space-y-0.5 list-disc ml-4 mb-2">
                  <li>Enter your PLC's IP address in the Host field.</li>
                  <li>Port <span className="font-mono bg-gray-800 px-1 rounded text-blue-300 text-xs">41100</span> is the default. Leave TLS unchecked for local network testing.</li>
                  <li>Click Connect. You should see 'Connected' in green.</li>
                </ul>
                <div className="bg-amber-900/30 border border-amber-700/50 rounded px-3 py-2 text-xs text-amber-300">
                  ⚠ If connection fails, verify: (1) the PLC is reachable via ping, (2) port 41100 is not blocked by a firewall, (3) firmware is 2021.6+.
                </div>
              </div>
            </div>

            {/* Step 6 */}
            <div className="flex gap-3">
              <div className="flex-shrink-0 bg-blue-600 text-white w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold">6</div>
              <div>
                <p className="text-sm font-medium text-gray-200 mb-1">Read a Variable</p>
                <p className="text-xs text-gray-400 mb-1">
                  Use the 'PLCnext Presets' dropdown to select 'ReadSingle — GDS variable', then:
                </p>
                <ul className="text-xs text-gray-400 space-y-0.5 list-disc ml-4 mb-2">
                  <li>Change the <span className="font-mono bg-gray-800 px-1 rounded text-blue-300 text-xs">portName</span> value to your actual variable path</li>
                  <li>Click Send</li>
                  <li>A successful response will show the value and data type</li>
                </ul>
                {/* Reference table */}
                <div className="bg-gray-800/60 border border-gray-700 rounded p-2 space-y-1">
                  <p className="text-xs text-gray-400 font-medium mb-1">Value field by type:</p>
                  {[
                    ['Bool', 'boolValue field'],
                    ['INT / INT16', 'int16Value field'],
                    ['REAL / Float', 'floatValue field'],
                    ['STRING', 'stringValue field'],
                  ].map(([type, field]) => (
                    <div key={type} className="flex items-center gap-2 text-xs">
                      <span className="font-mono bg-gray-700 px-1.5 py-0.5 rounded text-blue-300 w-24 text-center">{type}</span>
                      <span className="text-gray-500">→</span>
                      <span className="font-mono text-gray-300">{field}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Step 7 */}
            <div className="flex gap-3">
              <div className="flex-shrink-0 bg-blue-600 text-white w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold">7</div>
              <div className="flex-1">
                <p className="text-sm font-medium text-gray-200 mb-1">Write a Variable</p>
                <p className="text-xs text-gray-400 mb-1">
                  Select 'WriteSingle — boolean true' from presets.
                </p>
                <ul className="text-xs text-gray-400 space-y-0.5 list-disc ml-4 mb-2">
                  <li>Change <span className="font-mono bg-gray-800 px-1 rounded text-blue-300 text-xs">portName</span> to your variable path.</li>
                  <li>Change the value type to match your variable (<span className="font-mono bg-gray-800 px-1 rounded text-blue-300 text-xs">boolValue</span>, <span className="font-mono bg-gray-800 px-1 rounded text-blue-300 text-xs">int16Value</span>, <span className="font-mono bg-gray-800 px-1 rounded text-blue-300 text-xs">floatValue</span>, etc.)</li>
                  <li>Set the actual value you want to write.</li>
                </ul>
                <p className="text-xs text-gray-500 mb-1">Example JSON for writing INT value of 42:</p>
                <div className="relative">
                  <pre className="text-xs font-mono text-green-300 bg-gray-800 border border-gray-700 rounded p-3 overflow-x-auto whitespace-pre">
                    {WRITE_INT_EXAMPLE}
                  </pre>
                  <button
                    onClick={handleCopyExample}
                    className="absolute top-2 right-2 p-1.5 bg-gray-700 hover:bg-gray-600 rounded text-gray-400 hover:text-gray-200"
                    title="Copy"
                  >
                    {copiedExample ? (
                      <span className="text-xs text-green-400">✓</span>
                    ) : (
                      <Copy size={12} />
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Step 8 */}
            <div className="flex gap-3">
              <div className="flex-shrink-0 bg-blue-600 text-white w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold">8</div>
              <div>
                <p className="text-sm font-medium text-gray-200 mb-1">Common Errors</p>
                <div className="bg-gray-800/60 border border-gray-700 rounded p-2 space-y-1.5">
                  {[
                    ['UNAVAILABLE', 'gRPC not running or wrong port. Check firmware version.'],
                    ['NOT_FOUND', "Variable path doesn't exist. Check program instance name."],
                    ['InvalidAddress', 'Path format wrong. Must be Arp.Plc.Eclr/InstanceName.VarName'],
                    ['PERMISSION_DENIED', 'Check PLCnext user roles in WBM (Web Based Management)'],
                  ].map(([code, desc]) => (
                    <div key={code} className="flex items-start gap-2 text-xs">
                      <span className="font-mono bg-red-900/40 text-red-300 px-1.5 py-0.5 rounded flex-shrink-0">{code}</span>
                      <span className="text-gray-400">{desc}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── Existing Main Content ── */}
      <div className="p-6 space-y-6 overflow-y-auto flex-1">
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
    </div>
  );
}

export default GrpcClientPage;
