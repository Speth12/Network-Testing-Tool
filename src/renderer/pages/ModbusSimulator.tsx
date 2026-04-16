import React, { useState, useEffect } from 'react';
import { Play, Square, RefreshCw, Settings, Activity } from 'lucide-react';

type ConnectionType = 'tcp' | 'rtu';

interface SimulatorConfig {
  type: ConnectionType;
  port: number;
  serialPort: string;
  baudRate: number;
  slaveId: number;
}

interface RegisterBlock {
  type: 'coils' | 'discreteInputs' | 'holdingRegisters' | 'inputRegisters';
  label: string;
  addressRange: string;
  count: number;
}

interface RequestLog {
  id: string;
  timestamp: Date;
  slaveId: number;
  functionCode: number;
  address: number;
  quantity: number;
  type: 'read' | 'write';
}

const REGISTER_BLOCKS: RegisterBlock[] = [
  { type: 'coils', label: 'Coils (0xxxx)', addressRange: '0-9999', count: 100 },
  { type: 'discreteInputs', label: 'Discrete Inputs (1xxxx)', addressRange: '0-9999', count: 100 },
  { type: 'holdingRegisters', label: 'Holding Registers (4xxxx)', addressRange: '0-9999', count: 100 },
  { type: 'inputRegisters', label: 'Input Registers (3xxxx)', addressRange: '0-9999', count: 100 },
];

function ModbusSimulatorPage() {
  const [config, setConfig] = useState<SimulatorConfig>({
    type: 'tcp',
    port: 502,
    serialPort: 'COM2',
    baudRate: 9600,
    slaveId: 1,
  });

  const [isRunning, setIsRunning] = useState(false);
  const [simulatorId, setSimulatorId] = useState<string | null>(null);
  const [requestLog, setRequestLog] = useState<RequestLog[]>([]);
  const [activeBlock, setActiveBlock] = useState<RegisterBlock['type']>('holdingRegisters');

  // Register values
  const [coils, setCoils] = useState<boolean[]>(new Array(100).fill(false));
  const [discreteInputs, setDiscreteInputs] = useState<boolean[]>(new Array(100).fill(false));
  const [holdingRegisters, setHoldingRegisters] = useState<number[]>(new Array(100).fill(0));
  const [inputRegisters, setInputRegisters] = useState<number[]>(new Array(100).fill(0));

  // Stats
  const [stats, setStats] = useState({
    totalRequests: 0,
    reads: 0,
    writes: 0,
    errors: 0,
  });

  useEffect(() => {
    // Listen for incoming requests when simulator is running
    if (isRunning) {
      window.electronAPI.on('modbus-sim:request', (data: RequestLog) => {
        setRequestLog((prev) => [{ ...data, id: Date.now().toString(), timestamp: new Date() }, ...prev.slice(0, 99)]);
        setStats((prev) => ({
          ...prev,
          totalRequests: prev.totalRequests + 1,
          reads: data.type === 'read' ? prev.reads + 1 : prev.reads,
          writes: data.type === 'write' ? prev.writes + 1 : prev.writes,
        }));
      });
    }

    return () => {
      window.electronAPI.off('modbus-sim:request');
    };
  }, [isRunning]);

  const handleStart = async () => {
    try {
      const result = await window.electronAPI.modbusSimulator.start({
        type: config.type,
        port: config.type === 'tcp' ? config.port : undefined,
        serialPort: config.type === 'rtu' ? config.serialPort : undefined,
        slaveId: config.slaveId,
        coils: Object.fromEntries(coils.map((v, i) => [i, v])),
        discreteInputs: Object.fromEntries(discreteInputs.map((v, i) => [i, v])),
        holdingRegisters: Object.fromEntries(holdingRegisters.map((v, i) => [i, v])),
        inputRegisters: Object.fromEntries(inputRegisters.map((v, i) => [i, v])),
      });
      setSimulatorId(result.simulatorId);
      setIsRunning(true);
      setStats({ totalRequests: 0, reads: 0, writes: 0, errors: 0 });
    } catch (error) {
      console.error('Failed to start simulator:', error);
    }
  };

  const handleStop = async () => {
    if (simulatorId) {
      try {
        await window.electronAPI.modbusSimulator.stop(simulatorId);
      } catch (error) {
        console.error('Failed to stop simulator:', error);
      }
      setSimulatorId(null);
      setIsRunning(false);
    }
  };

  const updateRegisterValue = async (type: string, address: number, value: number | boolean) => {
    if (simulatorId) {
      await window.electronAPI.modbusSimulator.setRegisterValue(simulatorId, type, address, typeof value === 'boolean' ? (value ? 1 : 0) : value);
    }

    switch (type) {
      case 'coils':
        setCoils((prev) => {
          const newArr = [...prev];
          newArr[address] = value as boolean;
          return newArr;
        });
        break;
      case 'discreteInputs':
        setDiscreteInputs((prev) => {
          const newArr = [...prev];
          newArr[address] = value as boolean;
          return newArr;
        });
        break;
      case 'holdingRegisters':
        setHoldingRegisters((prev) => {
          const newArr = [...prev];
          newArr[address] = value as number;
          return newArr;
        });
        break;
      case 'inputRegisters':
        setInputRegisters((prev) => {
          const newArr = [...prev];
          newArr[address] = value as number;
          return newArr;
        });
        break;
    }
  };

  const fillPattern = (type: string, pattern: 'zeros' | 'sequence' | 'random') => {
    const values = Array(100).fill(0).map((_, i) => {
      switch (pattern) {
        case 'zeros':
          return type.includes('Inputs') || type === 'coils' ? false : 0;
        case 'sequence':
          return type.includes('Inputs') || type === 'coils' ? i % 2 === 0 : i;
        case 'random':
          return type.includes('Inputs') || type === 'coils'
            ? Math.random() > 0.5
            : Math.floor(Math.random() * 65536);
      }
    });

    switch (type) {
      case 'coils':
        setCoils(values as boolean[]);
        break;
      case 'discreteInputs':
        setDiscreteInputs(values as boolean[]);
        break;
      case 'holdingRegisters':
        setHoldingRegisters(values as number[]);
        break;
      case 'inputRegisters':
        setInputRegisters(values as number[]);
        break;
    }
  };

  const getCurrentValues = () => {
    switch (activeBlock) {
      case 'coils':
        return coils;
      case 'discreteInputs':
        return discreteInputs;
      case 'holdingRegisters':
        return holdingRegisters;
      case 'inputRegisters':
        return inputRegisters;
    }
  };

  const isBooleanType = activeBlock === 'coils' || activeBlock === 'discreteInputs';

  return (
    <div className="p-6 space-y-6">
      {/* Configuration & Control Panel */}
      <div className="card p-4">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-medium text-gray-300">Simulator Configuration</h3>
          <div className="flex items-center gap-2">
            <span
              className={`w-2 h-2 rounded-full ${isRunning ? 'bg-green-500 animate-pulse' : 'bg-gray-500'}`}
            />
            <span className="text-xs text-gray-400">
              {isRunning ? 'Running' : 'Stopped'}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
          <div>
            <label className="block text-xs text-gray-400 mb-1">Type</label>
            <select
              value={config.type}
              onChange={(e) => setConfig({ ...config, type: e.target.value as ConnectionType })}
              className="w-full"
              disabled={isRunning}
            >
              <option value="tcp">Modbus TCP</option>
              <option value="rtu">Modbus RTU</option>
            </select>
          </div>

          {config.type === 'tcp' ? (
            <div>
              <label className="block text-xs text-gray-400 mb-1">Listen Port</label>
              <input
                type="number"
                value={config.port}
                onChange={(e) => setConfig({ ...config, port: parseInt(e.target.value) })}
                className="w-full"
                disabled={isRunning}
              />
            </div>
          ) : (
            <div>
              <label className="block text-xs text-gray-400 mb-1">Serial Port</label>
              <input
                type="text"
                value={config.serialPort}
                onChange={(e) => setConfig({ ...config, serialPort: e.target.value })}
                className="w-full"
                disabled={isRunning}
              />
            </div>
          )}

          <div>
            <label className="block text-xs text-gray-400 mb-1">Slave ID</label>
            <input
              type="number"
              value={config.slaveId}
              onChange={(e) => setConfig({ ...config, slaveId: parseInt(e.target.value) })}
              min={1}
              max={247}
              className="w-full"
              disabled={isRunning}
            />
          </div>

          <div className="md:col-span-2 flex items-end gap-2">
            {!isRunning ? (
              <button onClick={handleStart} className="btn btn-success flex items-center gap-2">
                <Play size={16} />
                Start Simulator
              </button>
            ) : (
              <button onClick={handleStop} className="btn btn-danger flex items-center gap-2">
                <Square size={16} />
                Stop
              </button>
            )}
          </div>
        </div>

        {/* Stats */}
        {isRunning && (
          <div className="mt-4 pt-4 border-t border-gray-700 grid grid-cols-4 gap-4">
            <div className="text-center">
              <div className="text-2xl font-semibold text-white">{stats.totalRequests}</div>
              <div className="text-xs text-gray-500">Total Requests</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-semibold text-blue-400">{stats.reads}</div>
              <div className="text-xs text-gray-500">Reads</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-semibold text-green-400">{stats.writes}</div>
              <div className="text-xs text-gray-500">Writes</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-semibold text-red-400">{stats.errors}</div>
              <div className="text-xs text-gray-500">Errors</div>
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Register Editor */}
        <div className="lg:col-span-2 card">
          {/* Block Tabs */}
          <div className="tab-list">
            {REGISTER_BLOCKS.map((block) => (
              <button
                key={block.type}
                className={`tab ${activeBlock === block.type ? 'active' : ''}`}
                onClick={() => setActiveBlock(block.type)}
              >
                {block.label}
              </button>
            ))}
          </div>

          {/* Block Controls */}
          <div className="p-4 border-b border-gray-700 flex items-center justify-between">
            <span className="text-sm text-gray-400">
              Addresses 0-99 • {isBooleanType ? 'Boolean values' : '16-bit registers'}
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => fillPattern(activeBlock, 'zeros')}
                className="btn btn-secondary text-xs py-1"
              >
                Clear All
              </button>
              <button
                onClick={() => fillPattern(activeBlock, 'sequence')}
                className="btn btn-secondary text-xs py-1"
              >
                Fill Sequence
              </button>
              <button
                onClick={() => fillPattern(activeBlock, 'random')}
                className="btn btn-secondary text-xs py-1"
              >
                Randomize
              </button>
            </div>
          </div>

          {/* Register Grid */}
          <div className="p-4 overflow-auto max-h-96">
            <div className="grid grid-cols-10 gap-1">
              {getCurrentValues().map((value, idx) => (
                <div key={idx} className="relative group">
                  {isBooleanType ? (
                    <button
                      onClick={() => updateRegisterValue(activeBlock, idx, !value)}
                      className={`w-full aspect-square rounded text-xs font-mono flex items-center justify-center transition-colors ${
                        value
                          ? 'bg-green-600 text-white'
                          : 'bg-gray-700 text-gray-400 hover:bg-gray-600'
                      }`}
                    >
                      {value ? '1' : '0'}
                    </button>
                  ) : (
                    <input
                      type="number"
                      value={value as number}
                      onChange={(e) => updateRegisterValue(activeBlock, idx, parseInt(e.target.value) || 0)}
                      className="w-full aspect-square text-center text-xs font-mono p-0 bg-gray-700 border-gray-600"
                      min={0}
                      max={65535}
                    />
                  )}
                  <span className="absolute -top-5 left-1/2 -translate-x-1/2 text-[10px] text-gray-500 opacity-0 group-hover:opacity-100 transition-opacity">
                    {idx}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Request Log */}
        <div className="card flex flex-col">
          <div className="p-4 border-b border-gray-700 flex items-center justify-between">
            <h3 className="text-sm font-medium text-gray-300 flex items-center gap-2">
              <Activity size={16} />
              Request Log
            </h3>
            <button
              onClick={() => setRequestLog([])}
              className="text-xs text-gray-500 hover:text-gray-300"
            >
              Clear
            </button>
          </div>
          <div className="flex-1 overflow-auto max-h-96">
            {requestLog.length === 0 ? (
              <div className="p-4 text-center text-gray-500 text-sm">
                {isRunning ? 'Waiting for requests...' : 'Start simulator to see requests'}
              </div>
            ) : (
              <div className="divide-y divide-gray-800">
                {requestLog.map((req) => (
                  <div key={req.id} className="p-3 text-xs">
                    <div className="flex items-center justify-between mb-1">
                      <span
                        className={`px-1.5 py-0.5 rounded ${
                          req.type === 'read'
                            ? 'bg-blue-900/50 text-blue-400'
                            : 'bg-green-900/50 text-green-400'
                        }`}
                      >
                        FC{req.functionCode.toString().padStart(2, '0')}
                      </span>
                      <span className="text-gray-500">
                        {req.timestamp.toLocaleTimeString()}
                      </span>
                    </div>
                    <div className="text-gray-400">
                      Slave {req.slaveId} • Addr {req.address} • Qty {req.quantity}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default ModbusSimulatorPage;
