import React, { useState, useEffect, useRef, useCallback } from 'react';
import { v4 as uuidv4 } from 'uuid';
import {
  Plus, Trash2, RefreshCw, Play, Square, Edit3, Check, X, ChevronDown,
  Wifi, WifiOff, Activity,
} from 'lucide-react';
import { useConnectionStore, DashboardVar, DashboardProtocol } from '../stores/connectionStore';

// ── Runtime state per variable (not persisted) ─────────────────────────────
interface VarRuntime {
  value: any;
  rawValue: any;
  lastUpdated: number | null;
  error: string | null;
  connected: boolean;
}

const PROTOCOL_COLORS: Record<DashboardProtocol, string> = {
  rest:   'bg-yellow-900/40 text-yellow-300 border-yellow-700/50',
  modbus: 'bg-blue-900/40 text-blue-300 border-blue-700/50',
  opcua:  'bg-purple-900/40 text-purple-300 border-purple-700/50',
  mqtt:   'bg-green-900/40 text-green-300 border-green-700/50',
  grpc:   'bg-orange-900/40 text-orange-300 border-orange-700/50',
};

const PROTOCOL_LABELS: Record<DashboardProtocol, string> = {
  rest: 'REST', modbus: 'Modbus', opcua: 'OPC UA', mqtt: 'MQTT', grpc: 'gRPC',
};

const FC_LABELS: Record<string, string> = {
  fc01: 'FC01 Coils', fc02: 'FC02 Disc.In', fc03: 'FC03 Hold.Reg', fc04: 'FC04 In.Reg',
};

function formatValue(v: any): string {
  if (v === null || v === undefined) return '—';
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : v.toFixed(4).replace(/\.?0+$/, '');
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

// ── Add Variable Form ───────────────────────────────────────────────────────
interface AddVarFormProps {
  defaults: { rest: any; modbus: any; opcua: any; mqtt: any; grpc: any };
  onAdd: (v: DashboardVar) => void;
  onCancel: () => void;
}

function AddVarForm({ defaults, onAdd, onCancel }: AddVarFormProps) {
  const [protocol, setProtocol] = useState<DashboardProtocol>('rest');
  const [label, setLabel] = useState('');
  const [poll, setPoll] = useState('2000');

  // REST
  const [rIp, setRIp] = useState(defaults.rest.ip || '192.168.1.10');
  const [rPrefix, setRPrefix] = useState(defaults.rest.pathPrefix || 'Arp.Plc.Eclr/');
  const [rVar, setRVar] = useState('');
  const [rToken, setRToken] = useState(defaults.rest.token || '');
  const [rSkipTls, setRSkipTls] = useState(true);

  // Modbus
  const [mHost, setMHost] = useState(defaults.modbus.host || '192.168.1.10');
  const [mPort, setMPort] = useState(String(defaults.modbus.port || 502));
  const [mSlave, setMSlave] = useState(String(defaults.modbus.slaveId || 1));
  const [mFc, setMFc] = useState<'fc03' | 'fc04' | 'fc01' | 'fc02'>('fc03');
  const [mAddr, setMAddr] = useState('0');

  // OPC UA
  const [oUrl, setOUrl] = useState(defaults.opcua.endpointUrl || 'opc.tcp://192.168.1.10:4840');
  const [oNodeId, setONodeId] = useState('');

  // MQTT
  const [mqHost, setMqHost] = useState(defaults.mqtt.host || '192.168.1.10');
  const [mqPort, setMqPort] = useState(String(defaults.mqtt.port || 1883));
  const [mqTopic, setMqTopic] = useState('');
  const [mqUser, setMqUser] = useState(defaults.mqtt.username || '');
  const [mqPass, setMqPass] = useState(defaults.mqtt.password || '');

  // gRPC
  const [gHost, setGHost] = useState(defaults.grpc.host || '192.168.1.10');
  const [gPort, setGPort] = useState(String(defaults.grpc.port || 41100));
  const [gPort2, setGPort2] = useState('Arp.Plc.Eclr/');

  const handleAdd = () => {
    const base: DashboardVar = {
      id: uuidv4(),
      label: label || `${PROTOCOL_LABELS[protocol]} var`,
      protocol,
      pollIntervalMs: parseInt(poll) || 2000,
    };
    switch (protocol) {
      case 'rest':   base.rest   = { ip: rIp, pathPrefix: rPrefix, varName: rVar, token: rToken, skipTls: rSkipTls }; break;
      case 'modbus': base.modbus = { host: mHost, port: parseInt(mPort), slaveId: parseInt(mSlave), functionCode: mFc, address: parseInt(mAddr) }; break;
      case 'opcua':  base.opcua  = { endpointUrl: oUrl, nodeId: oNodeId }; break;
      case 'mqtt':   base.mqtt   = { host: mqHost, port: parseInt(mqPort), topic: mqTopic, username: mqUser, password: mqPass }; break;
      case 'grpc':   base.grpc   = { host: gHost, port: parseInt(gPort), portName: gPort2 }; break;
    }
    onAdd(base);
  };

  const isValid = () => {
    switch (protocol) {
      case 'rest':   return rIp && rVar;
      case 'modbus': return mHost && mAddr !== '';
      case 'opcua':  return oUrl && oNodeId;
      case 'mqtt':   return mqHost && mqTopic;
      case 'grpc':   return gHost && gPort2;
    }
  };

  return (
    <div className="bg-gray-800 border border-gray-700 rounded-lg p-4 space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-gray-200">Add Variable</span>
        <button onClick={onCancel} className="text-gray-500 hover:text-gray-300"><X size={16} /></button>
      </div>

      {/* Label + Protocol + Poll */}
      <div className="flex gap-2 flex-wrap">
        <input type="text" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Label (optional)"
          className="flex-1 text-sm min-w-32" />
        <select value={protocol} onChange={(e) => setProtocol(e.target.value as DashboardProtocol)} className="text-sm w-32">
          {(Object.keys(PROTOCOL_LABELS) as DashboardProtocol[]).map((p) => (
            <option key={p} value={p}>{PROTOCOL_LABELS[p]}</option>
          ))}
        </select>
        <div className="flex items-center gap-1">
          <span className="text-xs text-gray-400">Poll</span>
          <input type="number" value={poll} onChange={(e) => setPoll(e.target.value)} className="text-sm w-20" min="500" step="500" />
          <span className="text-xs text-gray-400">ms</span>
        </div>
      </div>

      {/* Protocol-specific fields */}
      {protocol === 'rest' && (
        <div className="grid grid-cols-2 gap-2">
          <div><label className="text-xs text-gray-400">PLC IP</label>
            <input type="text" value={rIp} onChange={(e) => setRIp(e.target.value)} className="w-full text-sm mt-0.5" /></div>
          <div><label className="text-xs text-gray-400">Path Prefix</label>
            <input type="text" value={rPrefix} onChange={(e) => setRPrefix(e.target.value)} className="w-full text-sm mt-0.5 font-mono" /></div>
          <div className="col-span-2"><label className="text-xs text-gray-400">Variable Name</label>
            <input type="text" value={rVar} onChange={(e) => setRVar(e.target.value)} placeholder="iTotal" className="w-full text-sm mt-0.5 font-mono" /></div>
          <div className="col-span-2"><label className="text-xs text-gray-400">Auth Token (leave empty for no-auth)</label>
            <input type="text" value={rToken} onChange={(e) => setRToken(e.target.value)} placeholder="Paste token from Quick Test" className="w-full text-sm mt-0.5 font-mono" /></div>
          <label className="flex items-center gap-2 text-xs text-gray-400 col-span-2 cursor-pointer">
            <input type="checkbox" checked={rSkipTls} onChange={(e) => setRSkipTls(e.target.checked)} />
            Skip TLS (self-signed cert)
          </label>
        </div>
      )}

      {protocol === 'modbus' && (
        <div className="grid grid-cols-2 gap-2">
          <div><label className="text-xs text-gray-400">Host</label>
            <input type="text" value={mHost} onChange={(e) => setMHost(e.target.value)} className="w-full text-sm mt-0.5" /></div>
          <div className="flex gap-2">
            <div className="flex-1"><label className="text-xs text-gray-400">Port</label>
              <input type="number" value={mPort} onChange={(e) => setMPort(e.target.value)} className="w-full text-sm mt-0.5" /></div>
            <div className="w-16"><label className="text-xs text-gray-400">Slave ID</label>
              <input type="number" value={mSlave} onChange={(e) => setMSlave(e.target.value)} className="w-full text-sm mt-0.5" /></div>
          </div>
          <div><label className="text-xs text-gray-400">Function Code</label>
            <select value={mFc} onChange={(e) => setMFc(e.target.value as any)} className="w-full text-sm mt-0.5">
              {Object.entries(FC_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <div><label className="text-xs text-gray-400">Address</label>
            <input type="number" value={mAddr} onChange={(e) => setMAddr(e.target.value)} className="w-full text-sm mt-0.5" /></div>
        </div>
      )}

      {protocol === 'opcua' && (
        <div className="space-y-2">
          <div><label className="text-xs text-gray-400">Endpoint URL</label>
            <input type="text" value={oUrl} onChange={(e) => setOUrl(e.target.value)} className="w-full text-sm mt-0.5 font-mono" /></div>
          <div><label className="text-xs text-gray-400">Node ID</label>
            <input type="text" value={oNodeId} onChange={(e) => setONodeId(e.target.value)} placeholder="ns=2;s=MyVar" className="w-full text-sm mt-0.5 font-mono" /></div>
        </div>
      )}

      {protocol === 'mqtt' && (
        <div className="grid grid-cols-2 gap-2">
          <div><label className="text-xs text-gray-400">Broker Host</label>
            <input type="text" value={mqHost} onChange={(e) => setMqHost(e.target.value)} className="w-full text-sm mt-0.5" /></div>
          <div><label className="text-xs text-gray-400">Port</label>
            <input type="number" value={mqPort} onChange={(e) => setMqPort(e.target.value)} className="w-full text-sm mt-0.5" /></div>
          <div className="col-span-2"><label className="text-xs text-gray-400">Topic</label>
            <input type="text" value={mqTopic} onChange={(e) => setMqTopic(e.target.value)} placeholder="test/topic" className="w-full text-sm mt-0.5 font-mono" /></div>
          <div><label className="text-xs text-gray-400">Username (opt.)</label>
            <input type="text" value={mqUser} onChange={(e) => setMqUser(e.target.value)} className="w-full text-sm mt-0.5" /></div>
          <div><label className="text-xs text-gray-400">Password (opt.)</label>
            <input type="password" value={mqPass} onChange={(e) => setMqPass(e.target.value)} className="w-full text-sm mt-0.5" /></div>
        </div>
      )}

      {protocol === 'grpc' && (
        <div className="grid grid-cols-2 gap-2">
          <div><label className="text-xs text-gray-400">Host</label>
            <input type="text" value={gHost} onChange={(e) => setGHost(e.target.value)} className="w-full text-sm mt-0.5" /></div>
          <div><label className="text-xs text-gray-400">Port</label>
            <input type="number" value={gPort} onChange={(e) => setGPort(e.target.value)} className="w-full text-sm mt-0.5" /></div>
          <div className="col-span-2"><label className="text-xs text-gray-400">Port Name (GDS path)</label>
            <input type="text" value={gPort2} onChange={(e) => setGPort2(e.target.value)} placeholder="Arp.Plc.Eclr/iTotal" className="w-full text-sm mt-0.5 font-mono" /></div>
        </div>
      )}

      <div className="flex gap-2 pt-1">
        <button onClick={handleAdd} disabled={!isValid()}
          className="btn btn-primary text-sm px-4 py-1.5 disabled:opacity-40">
          Add Variable
        </button>
        <button onClick={onCancel} className="btn btn-secondary text-sm px-4 py-1.5">Cancel</button>
      </div>
    </div>
  );
}

// ── Main Dashboard Page ─────────────────────────────────────────────────────
const PLCNEXT_PROTO_CONTENT = `syntax = "proto3";
package Arp.Plc.DataAccess.Services.Grpc;
service DataAccessService {
  rpc ReadSingle (ReadSingleRequest) returns (ReadSingleResponse);
  rpc WriteSingle (WriteSingleRequest) returns (WriteSingleResponse);
}
message ReadSingleRequest { string portName = 1; }
message ReadSingleResponse { IDataAccessValueDto value = 1; }
message WriteSingleRequest { string portName = 1; IDataAccessValueDto value = 2; }
message WriteSingleResponse { DataAccessError error = 1; }
message IDataAccessValueDto { DataAccessError error = 1; int32 arraySize = 2; DataAccessValueType value = 3; }
message DataAccessValueType { oneof value { bool boolValue=1; int32 int32Value=2; uint32 uint32Value=3; int64 int64Value=4; uint64 uint64Value=5; float floatValue=6; double doubleValue=7; string stringValue=8; } }
enum DataAccessError { None=0; Fail=1; TypeMismatch=2; OutOfBounds=3; IsNotAnArray=4; }`;

function DashboardPage() {
  const { dashboardVars, addDashboardVar, removeDashboardVar, modbus: storeModbus, opcua: storeOpcua, mqtt: storeMqtt, grpc: storeGrpc } = useConnectionStore();

  const [runtimes, setRuntimes] = useState<Record<string, VarRuntime>>({});
  const [polling, setPolling] = useState(true);
  const [showAdd, setShowAdd] = useState(false);

  // Write state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [writeVal, setWriteVal] = useState('');
  const [writeStatus, setWriteStatus] = useState<Record<string, { ok: boolean; msg: string }>>({});

  // Connections per variable id
  const connRefs = useRef<Record<string, string>>({}); // varId -> connectionId/sessionId
  const pollTimers = useRef<Record<string, ReturnType<typeof setInterval>>>({});
  const mqttListeners = useRef<Record<string, boolean>>({}); // varId -> subscribed

  // ── Polling functions ───────────────────────────────────────────────────
  const setRuntime = useCallback((id: string, patch: Partial<VarRuntime>) => {
    setRuntimes((prev) => ({ ...prev, [id]: { value: null, rawValue: null, lastUpdated: null, error: null, connected: false, ...prev[id], ...patch } }));
  }, []);

  const pollRest = useCallback(async (v: DashboardVar) => {
    if (!v.rest) return;
    const { ip, pathPrefix, varName, token, skipTls } = v.rest;
    const headers: Record<string, string> = token ? { Authorization: token } : {};
    const result = await window.electronAPI.rest.send({
      method: 'GET',
      url: `https://${ip}/_pxc_api/api/variables?pathPrefix=${encodeURIComponent(pathPrefix)}&paths=${encodeURIComponent(varName)}`,
      headers,
      auth: { type: 'none' },
      skipTls,
    });
    const data = typeof result.data === 'string' ? JSON.parse(result.data) : result.data;
    const varData = data?.variables?.[0];
    if (varData?.error?.reason && varData.error.reason !== 'None') throw new Error(varData.error.reason);
    return varData?.value;
  }, []);

  const pollModbus = useCallback(async (v: DashboardVar) => {
    if (!v.modbus) return;
    const { host, port, slaveId, functionCode, address } = v.modbus;
    if (!connRefs.current[v.id]) {
      const r = await window.electronAPI.modbus.connect({ type: 'tcp', host, port, slaveId });
      connRefs.current[v.id] = r.connectionId;
    }
    const cid = connRefs.current[v.id];
    let result: { data: number[] | boolean[] };
    switch (functionCode) {
      case 'fc01': result = await window.electronAPI.modbus.readCoils(cid, address, 1); break;
      case 'fc02': result = await window.electronAPI.modbus.readDiscreteInputs(cid, address, 1); break;
      case 'fc04': result = await window.electronAPI.modbus.readInputRegisters(cid, address, 1); break;
      default:     result = await window.electronAPI.modbus.readHoldingRegisters(cid, address, 1);
    }
    return result.data?.[0];
  }, []);

  const pollOpcua = useCallback(async (v: DashboardVar) => {
    if (!v.opcua) return;
    const { endpointUrl, nodeId } = v.opcua;
    if (!connRefs.current[v.id]) {
      const r = await window.electronAPI.opcua.connect({ endpointUrl, securityMode: 'None', username: '', password: '' });
      connRefs.current[v.id] = r.sessionId;
    }
    const sid = connRefs.current[v.id];
    const result = await window.electronAPI.opcua.read(sid, [nodeId]);
    return result?.[0]?.value?.value;
  }, []);

  const setupMqtt = useCallback(async (v: DashboardVar) => {
    if (!v.mqtt || mqttListeners.current[v.id]) return;
    const { host, port, topic, username, password } = v.mqtt;
    const r = await window.electronAPI.mqtt.connect({
      host, port,
      clientId: `dashboard_${v.id.slice(0, 8)}`,
      username: username || undefined,
      password: password || undefined,
    });
    connRefs.current[v.id] = r.connectionId;
    await window.electronAPI.mqtt.subscribe(r.connectionId, topic, 0);
    mqttListeners.current[v.id] = true;
    setRuntime(v.id, { connected: true });

    window.electronAPI.on('mqtt:message', (msg: any) => {
      if (msg.connectionId === connRefs.current[v.id] && msg.topic === topic) {
        setRuntime(v.id, { value: msg.payload, rawValue: msg.payload, lastUpdated: Date.now(), error: null, connected: true });
      }
    });
  }, [setRuntime]);

  const pollGrpc = useCallback(async (v: DashboardVar) => {
    if (!v.grpc) return;
    const { host, port, portName } = v.grpc;
    if (!connRefs.current[v.id]) {
      const protoResult = await window.electronAPI.grpc.loadProto({ type: 'content', protoContent: PLCNEXT_PROTO_CONTENT });
      const svc = protoResult.services?.[0];
      const r = await window.electronAPI.grpc.connect({
        host, port: port,
        protoPath: protoResult.protoPath,
        packagePath: svc?.packagePath ?? '',
        serviceName: svc?.name ?? 'DataAccessService',
        ssl: false,
      });
      connRefs.current[v.id] = r.connectionId;
    }
    const cid = connRefs.current[v.id];
    const result = await window.electronAPI.grpc.call(cid, 'ReadSingle', { portName }, {});
    const val = result?.value?.value;
    if (!val) return null;
    // Extract the oneof value
    return Object.values(val).find((x) => x !== undefined && x !== null) ?? null;
  }, []);

  // ── Poll a single variable ──────────────────────────────────────────────
  const doPoll = useCallback(async (v: DashboardVar) => {
    try {
      if (v.protocol === 'mqtt') {
        await setupMqtt(v);
        return;
      }
      let value: any;
      switch (v.protocol) {
        case 'rest':   value = await pollRest(v); break;
        case 'modbus': value = await pollModbus(v); break;
        case 'opcua':  value = await pollOpcua(v); break;
        case 'grpc':   value = await pollGrpc(v); break;
      }
      setRuntime(v.id, { value, rawValue: value, lastUpdated: Date.now(), error: null, connected: true });
    } catch (err: any) {
      setRuntime(v.id, { error: err.message, lastUpdated: Date.now(), connected: false });
    }
  }, [pollRest, pollModbus, pollOpcua, setupMqtt, pollGrpc, setRuntime]);

  // ── Start/stop polling ──────────────────────────────────────────────────
  const startPoll = useCallback((v: DashboardVar) => {
    doPoll(v);
    if (v.protocol !== 'mqtt') {
      const t = setInterval(() => doPoll(v), v.pollIntervalMs);
      pollTimers.current[v.id] = t;
    }
  }, [doPoll]);

  const stopPoll = useCallback((id: string) => {
    clearInterval(pollTimers.current[id]);
    delete pollTimers.current[id];
  }, []);

  const disconnectVar = useCallback(async (v: DashboardVar) => {
    stopPoll(v.id);
    const cid = connRefs.current[v.id];
    if (!cid) return;
    try {
      switch (v.protocol) {
        case 'modbus': await window.electronAPI.modbus.disconnect(cid); break;
        case 'opcua':  await window.electronAPI.opcua.disconnect(cid); break;
        case 'mqtt':   await window.electronAPI.mqtt.disconnect(cid); break;
        case 'grpc':   await window.electronAPI.grpc.disconnect(cid); break;
      }
    } catch { /* ignore */ }
    delete connRefs.current[v.id];
    delete mqttListeners.current[v.id];
  }, [stopPoll]);

  // ── Lifecycle ───────────────────────────────────────────────────────────
  useEffect(() => {
    if (polling) dashboardVars.forEach(startPoll);
    return () => { dashboardVars.forEach((v) => stopPoll(v.id)); };
  }, []); // intentionally run once on mount

  const handleTogglePolling = () => {
    if (polling) {
      dashboardVars.forEach((v) => stopPoll(v.id));
    } else {
      dashboardVars.forEach(startPoll);
    }
    setPolling((p) => !p);
  };

  const handleAdd = (v: DashboardVar) => {
    addDashboardVar(v);
    setShowAdd(false);
    if (polling) startPoll(v);
  };

  const handleRemove = async (v: DashboardVar) => {
    await disconnectVar(v);
    removeDashboardVar(v.id);
    setRuntimes((prev) => { const n = { ...prev }; delete n[v.id]; return n; });
  };

  const handleRefresh = (v: DashboardVar) => {
    stopPoll(v.id);
    startPoll(v);
  };

  // ── Write ───────────────────────────────────────────────────────────────
  const handleWrite = async (v: DashboardVar) => {
    const raw = writeVal.trim();
    const numVal = !isNaN(Number(raw)) && raw !== '' ? Number(raw) : raw === 'true' ? true : raw === 'false' ? false : raw;
    try {
      switch (v.protocol) {
        case 'rest': {
          if (!v.rest) break;
          const headers: Record<string, string> = v.rest.token ? { Authorization: v.rest.token } : {};
          await window.electronAPI.rest.send({
            method: 'PUT',
            url: `https://${v.rest.ip}/_pxc_api/api/variables/`,
            headers,
            body: { pathPrefix: v.rest.pathPrefix, variables: [{ path: v.rest.varName, value: numVal, valueType: 'Constant' }] },
            auth: { type: 'none' },
            skipTls: v.rest.skipTls,
          });
          break;
        }
        case 'modbus': {
          if (!v.modbus) break;
          let cid = connRefs.current[v.id];
          if (!cid) { const r = await window.electronAPI.modbus.connect({ type: 'tcp', host: v.modbus.host, port: v.modbus.port, slaveId: v.modbus.slaveId }); cid = r.connectionId; connRefs.current[v.id] = cid; }
          const fc = v.modbus.functionCode;
          if (fc === 'fc01' || fc === 'fc05') await window.electronAPI.modbus.writeSingleCoil(cid, v.modbus.address, Boolean(numVal));
          else await window.electronAPI.modbus.writeSingleRegister(cid, v.modbus.address, Number(numVal));
          break;
        }
        case 'opcua': {
          if (!v.opcua) break;
          let sid = connRefs.current[v.id];
          if (!sid) { const r = await window.electronAPI.opcua.connect({ endpointUrl: v.opcua.endpointUrl, securityMode: 'None', username: '', password: '' }); sid = r.sessionId; connRefs.current[v.id] = sid; }
          await window.electronAPI.opcua.write(sid, v.opcua.nodeId, numVal);
          break;
        }
        case 'mqtt': {
          if (!v.mqtt) break;
          const cid = connRefs.current[v.id];
          if (cid) await window.electronAPI.mqtt.publish(cid, v.mqtt.topic, raw);
          break;
        }
        case 'grpc': {
          if (!v.grpc) break;
          const cid = connRefs.current[v.id];
          if (!cid) break;
          const valObj = typeof numVal === 'boolean' ? { boolValue: numVal } : typeof numVal === 'number' && Number.isInteger(numVal) ? { int32Value: numVal } : { floatValue: numVal };
          await window.electronAPI.grpc.call(cid, 'WriteSingle', { portName: v.grpc.portName, value: { value: valObj } }, {});
          break;
        }
      }
      setWriteStatus((prev) => ({ ...prev, [v.id]: { ok: true, msg: 'Written ✓' } }));
      setTimeout(() => setWriteStatus((prev) => { const n = { ...prev }; delete n[v.id]; return n; }), 2000);
      setEditingId(null);
      setTimeout(() => doPoll(v), 200);
    } catch (err: any) {
      setWriteStatus((prev) => ({ ...prev, [v.id]: { ok: false, msg: err.message } }));
    }
  };

  // ── Defaults for Add form ───────────────────────────────────────────────
  const addDefaults = {
    rest: { ip: '', pathPrefix: 'Arp.Plc.Eclr/', token: '' },
    modbus: { host: useConnectionStore.getState().modbus.host, port: useConnectionStore.getState().modbus.port, slaveId: useConnectionStore.getState().modbus.unitId },
    opcua: { endpointUrl: useConnectionStore.getState().opcua.endpointUrl },
    mqtt: { host: useConnectionStore.getState().mqtt.host, port: useConnectionStore.getState().mqtt.port, username: useConnectionStore.getState().mqtt.username, password: useConnectionStore.getState().mqtt.password },
    grpc: { host: useConnectionStore.getState().grpc.host, port: useConnectionStore.getState().grpc.port },
  };

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Header bar */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-800 flex-shrink-0">
        <div className="flex items-center gap-3">
          <Activity size={18} className="text-blue-400" />
          <span className="text-sm font-medium text-gray-200">{dashboardVars.length} variable{dashboardVars.length !== 1 ? 's' : ''}</span>
          <span className={`flex items-center gap-1.5 text-xs px-2 py-0.5 rounded-full ${polling ? 'bg-green-900/40 text-green-400' : 'bg-gray-700 text-gray-400'}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${polling ? 'bg-green-400 animate-pulse' : 'bg-gray-500'}`} />
            {polling ? 'Live' : 'Paused'}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={handleTogglePolling}
            className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded border transition-colors ${polling ? 'bg-gray-800 border-gray-700 text-gray-300 hover:bg-gray-700' : 'bg-green-700/60 border-green-600 text-green-300 hover:bg-green-700'}`}>
            {polling ? <Square size={12} /> : <Play size={12} />}
            {polling ? 'Pause' : 'Resume'}
          </button>
          <button onClick={() => setShowAdd(true)} className="flex items-center gap-1.5 btn btn-primary text-xs px-3 py-1.5">
            <Plus size={14} /> Add Variable
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-4 space-y-4">
        {/* Add form */}
        {showAdd && (
          <AddVarForm defaults={addDefaults} onAdd={handleAdd} onCancel={() => setShowAdd(false)} />
        )}

        {/* Empty state */}
        {dashboardVars.length === 0 && !showAdd && (
          <div className="flex flex-col items-center justify-center h-64 text-gray-500 space-y-3">
            <Activity size={48} className="opacity-20" />
            <p className="text-sm">No variables yet.</p>
            <p className="text-xs text-gray-600">Click <strong className="text-gray-400">+ Add Variable</strong> to start monitoring live data from any protocol.</p>
            <button onClick={() => setShowAdd(true)} className="btn btn-primary text-sm px-4 py-2 flex items-center gap-2 mt-2">
              <Plus size={16} /> Add Variable
            </button>
          </div>
        )}

        {/* Variable cards */}
        {dashboardVars.length > 0 && (
          <div className="overflow-hidden rounded-lg border border-gray-700">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-700 bg-gray-800/50">
                  <th className="text-left px-4 py-2 text-xs text-gray-400 font-medium w-4"></th>
                  <th className="text-left px-4 py-2 text-xs text-gray-400 font-medium">Label</th>
                  <th className="text-left px-4 py-2 text-xs text-gray-400 font-medium">Protocol</th>
                  <th className="text-left px-4 py-2 text-xs text-gray-400 font-medium">Variable</th>
                  <th className="text-left px-4 py-2 text-xs text-gray-400 font-medium">Value</th>
                  <th className="text-left px-4 py-2 text-xs text-gray-400 font-medium">Write</th>
                  <th className="text-left px-4 py-2 text-xs text-gray-400 font-medium">Updated</th>
                  <th className="px-4 py-2 w-20"></th>
                </tr>
              </thead>
              <tbody>
                {dashboardVars.map((v) => {
                  const rt = runtimes[v.id] ?? { value: null, rawValue: null, lastUpdated: null, error: null, connected: false };
                  const isEditing = editingId === v.id;
                  const ws = writeStatus[v.id];
                  const varPath = v.rest ? `${v.rest.pathPrefix}${v.rest.varName}` :
                    v.modbus ? `Addr ${v.modbus.address} (${FC_LABELS[v.modbus.functionCode]})` :
                    v.opcua ? v.opcua.nodeId :
                    v.mqtt ? v.mqtt.topic :
                    v.grpc ? v.grpc.portName : '';
                  const host = v.rest?.ip ?? v.modbus?.host ?? v.mqtt?.host ?? v.grpc?.host ?? (v.opcua?.endpointUrl ?? '');

                  return (
                    <tr key={v.id} className="border-b border-gray-800 hover:bg-gray-800/30 transition-colors">
                      {/* Status dot */}
                      <td className="px-4 py-3">
                        <span className={`block w-2 h-2 rounded-full ${rt.error ? 'bg-red-500' : rt.connected ? 'bg-green-400 animate-pulse' : 'bg-gray-600'}`} title={rt.error ?? (rt.connected ? 'Connected' : 'Waiting')} />
                      </td>

                      {/* Label */}
                      <td className="px-4 py-3 font-medium text-gray-200 max-w-32 truncate">{v.label}</td>

                      {/* Protocol badge */}
                      <td className="px-4 py-3">
                        <span className={`text-xs px-2 py-0.5 rounded border font-medium ${PROTOCOL_COLORS[v.protocol]}`}>
                          {PROTOCOL_LABELS[v.protocol]}
                        </span>
                      </td>

                      {/* Variable path */}
                      <td className="px-4 py-3 font-mono text-xs text-gray-400 max-w-48 truncate" title={varPath}>{varPath}</td>

                      {/* Value */}
                      <td className="px-4 py-3">
                        {rt.error ? (
                          <span className="text-xs text-red-400" title={rt.error}>{rt.error.slice(0, 24)}{rt.error.length > 24 ? '…' : ''}</span>
                        ) : (
                          <span className={`font-mono text-sm font-medium ${rt.value === null ? 'text-gray-600' : 'text-white'}`}>
                            {rt.value === null ? '—' : formatValue(rt.value)}
                          </span>
                        )}
                      </td>

                      {/* Write */}
                      <td className="px-4 py-3">
                        {isEditing ? (
                          <div className="flex items-center gap-1">
                            <input
                              type="text"
                              value={writeVal}
                              onChange={(e) => setWriteVal(e.target.value)}
                              onKeyDown={(e) => { if (e.key === 'Enter') handleWrite(v); if (e.key === 'Escape') setEditingId(null); }}
                              autoFocus
                              className="w-24 text-xs font-mono py-0.5 px-1.5"
                            />
                            <button onClick={() => handleWrite(v)} className="text-green-400 hover:text-green-300"><Check size={14} /></button>
                            <button onClick={() => setEditingId(null)} className="text-gray-500 hover:text-gray-300"><X size={14} /></button>
                          </div>
                        ) : ws ? (
                          <span className={`text-xs ${ws.ok ? 'text-green-400' : 'text-red-400'}`}>{ws.msg}</span>
                        ) : (
                          <button
                            onClick={() => { setEditingId(v.id); setWriteVal(rt.value !== null ? String(rt.value) : ''); }}
                            className="flex items-center gap-1 text-xs text-gray-500 hover:text-gray-200 px-2 py-0.5 rounded hover:bg-gray-700"
                          >
                            <Edit3 size={12} /> Write
                          </button>
                        )}
                      </td>

                      {/* Last updated */}
                      <td className="px-4 py-3 text-xs text-gray-600">
                        {rt.lastUpdated ? new Date(rt.lastUpdated).toLocaleTimeString() : '—'}
                      </td>

                      {/* Actions */}
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1">
                          <button onClick={() => handleRefresh(v)} title="Refresh now"
                            className="p-1 text-gray-500 hover:text-blue-400 hover:bg-gray-700 rounded">
                            <RefreshCw size={13} />
                          </button>
                          <button onClick={() => handleRemove(v)} title="Remove"
                            className="p-1 text-gray-500 hover:text-red-400 hover:bg-gray-700 rounded">
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Poll interval info */}
        {dashboardVars.length > 0 && (
          <p className="text-xs text-gray-600 text-center">
            Variables poll at their configured intervals. MQTT variables update on message receipt. Click any value's <strong className="text-gray-500">Write</strong> button to send a new value.
          </p>
        )}
      </div>
    </div>
  );
}

export default DashboardPage;
