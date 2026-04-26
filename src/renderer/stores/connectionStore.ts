import { create } from 'zustand';

// ── Dashboard variable config (persisted) ──────────────────────────────────
export type DashboardProtocol = 'rest' | 'modbus' | 'opcua' | 'mqtt' | 'grpc';

export interface DashboardVar {
  id: string;
  label: string;
  protocol: DashboardProtocol;
  pollIntervalMs: number;
  rest?: {
    ip: string;
    pathPrefix: string;
    varName: string;
    token: string;
    skipTls: boolean;
  };
  modbus?: {
    host: string;
    port: number;
    slaveId: number;
    functionCode: 'fc03' | 'fc04' | 'fc01' | 'fc02';
    address: number;
  };
  opcua?: {
    endpointUrl: string;
    nodeId: string;
  };
  mqtt?: {
    host: string;
    port: number;
    topic: string;
    username?: string;
    password?: string;
  };
  grpc?: {
    host: string;
    port: number;
    portName: string;
  };
}

interface ScanResult {
  ip: string;
  mac?: string;
  hostname?: string;
  manufacturer?: string;
  responseTime?: number;
}

interface ModbusState {
  host: string;
  port: number;
  unitId: number;
}

interface OpcuaState {
  endpointUrl: string;
}

interface MqttState {
  host: string;
  port: number;
  username: string;
  password: string;
  clientId: string;
}

interface GrpcState {
  host: string;
  port: number;
}

interface PortScannerState {
  host: string;
}

interface ConnectionStore {
  scanResults: ScanResult[];
  setScanResults: (results: ScanResult[]) => void;

  dashboardVars: DashboardVar[];
  addDashboardVar: (v: DashboardVar) => void;
  removeDashboardVar: (id: string) => void;
  updateDashboardVar: (id: string, patch: Partial<DashboardVar>) => void;

  modbus: ModbusState;
  setModbus: (s: Partial<ModbusState>) => void;

  opcua: OpcuaState;
  setOpcua: (s: Partial<OpcuaState>) => void;

  mqtt: MqttState;
  setMqtt: (s: Partial<MqttState>) => void;

  grpc: GrpcState;
  setGrpc: (s: Partial<GrpcState>) => void;

  portScanner: PortScannerState;
  setPortScanner: (s: Partial<PortScannerState>) => void;
}

export const useConnectionStore = create<ConnectionStore>((set) => ({
  scanResults: [],
  setScanResults: (results) => set({ scanResults: results }),

  dashboardVars: [],
  addDashboardVar: (v) => set((s) => ({ dashboardVars: [...s.dashboardVars, v] })),
  removeDashboardVar: (id) => set((s) => ({ dashboardVars: s.dashboardVars.filter((v) => v.id !== id) })),
  updateDashboardVar: (id, patch) => set((s) => ({ dashboardVars: s.dashboardVars.map((v) => v.id === id ? { ...v, ...patch } : v) })),

  modbus: { host: '', port: 502, unitId: 1 },
  setModbus: (s) => set((state) => ({ modbus: { ...state.modbus, ...s } })),

  opcua: { endpointUrl: '' },
  setOpcua: (s) => set((state) => ({ opcua: { ...state.opcua, ...s } })),

  mqtt: { host: '', port: 1883, username: '', password: '', clientId: `mqtt_${Date.now()}` },
  setMqtt: (s) => set((state) => ({ mqtt: { ...state.mqtt, ...s } })),

  grpc: { host: '', port: 41100 },
  setGrpc: (s) => set((state) => ({ grpc: { ...state.grpc, ...s } })),

  portScanner: { host: '' },
  setPortScanner: (s) => set((state) => ({ portScanner: { ...state.portScanner, ...s } })),
}));
