import { contextBridge, ipcRenderer } from 'electron';

// Expose protected methods to the renderer process
contextBridge.exposeInMainWorld('electronAPI', {
  // Network Scanner
  network: {
    scanSubnet: (subnet: string) => ipcRenderer.invoke('network:scan-subnet', subnet),
    getInterfaces: () => ipcRenderer.invoke('network:get-interfaces'),
    ping: (host: string) => ipcRenderer.invoke('network:ping', host),
    portScan: (host: string, ports: number[]) => ipcRenderer.invoke('network:port-scan', host, ports),
  },

  // Modbus
  modbus: {
    connect: (config: any) => ipcRenderer.invoke('modbus:connect', config),
    disconnect: (connectionId: string) => ipcRenderer.invoke('modbus:disconnect', connectionId),
    readCoils: (connectionId: string, address: number, count: number) =>
      ipcRenderer.invoke('modbus:read-coils', connectionId, address, count),
    readDiscreteInputs: (connectionId: string, address: number, count: number) =>
      ipcRenderer.invoke('modbus:read-discrete-inputs', connectionId, address, count),
    readHoldingRegisters: (connectionId: string, address: number, count: number) =>
      ipcRenderer.invoke('modbus:read-holding-registers', connectionId, address, count),
    readInputRegisters: (connectionId: string, address: number, count: number) =>
      ipcRenderer.invoke('modbus:read-input-registers', connectionId, address, count),
    writeSingleCoil: (connectionId: string, address: number, value: boolean) =>
      ipcRenderer.invoke('modbus:write-single-coil', connectionId, address, value),
    writeSingleRegister: (connectionId: string, address: number, value: number) =>
      ipcRenderer.invoke('modbus:write-single-register', connectionId, address, value),
    writeMultipleCoils: (connectionId: string, address: number, values: boolean[]) =>
      ipcRenderer.invoke('modbus:write-multiple-coils', connectionId, address, values),
    writeMultipleRegisters: (connectionId: string, address: number, values: number[]) =>
      ipcRenderer.invoke('modbus:write-multiple-registers', connectionId, address, values),
    scanSlaves: (config: any) => ipcRenderer.invoke('modbus:scan-slaves', config),
  },

  // Modbus Simulator
  modbusSimulator: {
    start: (config: any) => ipcRenderer.invoke('modbus-sim:start', config),
    stop: (simulatorId: string) => ipcRenderer.invoke('modbus-sim:stop', simulatorId),
    setRegisterValue: (simulatorId: string, type: string, address: number, value: number) =>
      ipcRenderer.invoke('modbus-sim:set-value', simulatorId, type, address, value),
    getStatus: (simulatorId: string) => ipcRenderer.invoke('modbus-sim:get-status', simulatorId),
  },

  // OPC UA
  opcua: {
    discover: (endpointUrl: string) => ipcRenderer.invoke('opcua:discover', endpointUrl),
    connect: (config: any) => ipcRenderer.invoke('opcua:connect', config),
    disconnect: (sessionId: string) => ipcRenderer.invoke('opcua:disconnect', sessionId),
    browse: (sessionId: string, nodeId: string) => ipcRenderer.invoke('opcua:browse', sessionId, nodeId),
    read: (sessionId: string, nodeIds: string[]) => ipcRenderer.invoke('opcua:read', sessionId, nodeIds),
    write: (sessionId: string, nodeId: string, value: any, dataType?: string) =>
      ipcRenderer.invoke('opcua:write', sessionId, nodeId, value, dataType),
    subscribe: (sessionId: string, nodeIds: string[], interval: number) =>
      ipcRenderer.invoke('opcua:subscribe', sessionId, nodeIds, interval),
    unsubscribe: (sessionId: string, subscriptionId: string) =>
      ipcRenderer.invoke('opcua:unsubscribe', sessionId, subscriptionId),
  },

  // REST API Client
  rest: {
    send: (request: any) => ipcRenderer.invoke('rest:send', request),
    cancelRequest: (requestId: string) => ipcRenderer.invoke('rest:cancel', requestId),
  },

  // MQTT Client
  mqtt: {
    connect: (config: any) => ipcRenderer.invoke('mqtt:connect', config),
    disconnect: (connectionId: string) => ipcRenderer.invoke('mqtt:disconnect', connectionId),
    subscribe: (connectionId: string, topic: string, qos?: 0 | 1 | 2) =>
      ipcRenderer.invoke('mqtt:subscribe', connectionId, topic, qos),
    unsubscribe: (connectionId: string, topic: string) =>
      ipcRenderer.invoke('mqtt:unsubscribe', connectionId, topic),
    publish: (connectionId: string, topic: string, payload: string, options?: any) =>
      ipcRenderer.invoke('mqtt:publish', connectionId, topic, payload, options),
    getSubscriptions: (connectionId: string) =>
      ipcRenderer.invoke('mqtt:get-subscriptions', connectionId),
  },

  // gRPC Client
  grpc: {
    loadProto: (opts: any) => ipcRenderer.invoke('grpc:load-proto', opts),
    connect: (config: any) => ipcRenderer.invoke('grpc:connect', config),
    call: (connectionId: string, method: string, request: any, metadata?: any) =>
      ipcRenderer.invoke('grpc:call', connectionId, method, request, metadata),
    disconnect: (connectionId: string) => ipcRenderer.invoke('grpc:disconnect', connectionId),
  },

  // Raw protocol testing
  raw: {
    httpsRequest: (opts: any) => ipcRenderer.invoke('raw:https-request', opts),
    tlsProbe: (opts: any) => ipcRenderer.invoke('raw:tls-probe', opts),
    udpSend: (opts: any) => ipcRenderer.invoke('raw:udp-send', opts),
    tcpSend: (opts: any) => ipcRenderer.invoke('raw:tcp-send', opts),
  },

  // Database / Projects
  db: {
    saveDevice: (device: any) => ipcRenderer.invoke('db:save-device', device),
    getDevices: (filter?: any) => ipcRenderer.invoke('db:get-devices', filter),
    deleteDevice: (deviceId: string) => ipcRenderer.invoke('db:delete-device', deviceId),
    saveProject: (project: any) => ipcRenderer.invoke('db:save-project', project),
    loadProject: (projectId: string) => ipcRenderer.invoke('db:load-project', projectId),
    getProjects: () => ipcRenderer.invoke('db:get-projects'),
    exportData: (format: 'json' | 'csv', data: any) => ipcRenderer.invoke('db:export', format, data),
  },

  // Events (renderer listens to these)
  on: (channel: string, callback: (...args: any[]) => void) => {
    const validChannels = [
      'modbus:data',
      'modbus:error',
      'modbus:scan-progress',
      'opcua:data-change',
      'opcua:error',
      'network:scan-progress',
      'modbus-sim:request',
      'mqtt:message',
      'mqtt:disconnected',
      'mqtt:error',
    ];
    if (validChannels.includes(channel)) {
      ipcRenderer.on(channel, (_, ...args) => callback(...args));
    }
  },
  off: (channel: string) => {
    ipcRenderer.removeAllListeners(channel);
  },
});
