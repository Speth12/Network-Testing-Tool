import React, { useState, useCallback, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Play,
  Square,
  RefreshCw,
  Link,
  Unlink,
  Search,
  Download,
  Upload,
  Trash2,
  Plus,
  Copy
} from 'lucide-react';
import { useConnectionStore } from '../stores/connectionStore';

type ConnectionType = 'tcp' | 'rtu';
type FunctionCode = 'fc01' | 'fc02' | 'fc03' | 'fc04' | 'fc05' | 'fc06' | 'fc15' | 'fc16';
type DataFormat = 'hex' | 'uint16' | 'int16' | 'uint32' | 'int32' | 'float32' | 'binary';

interface ModbusConfig {
  type: ConnectionType;
  host: string;
  port: number;
  serialPort: string;
  baudRate: number;
  dataBits: number;
  stopBits: number;
  parity: 'none' | 'even' | 'odd';
  slaveId: number;
}

interface RegisterData {
  address: number;
  value: number;
  rawHex: string;
}

interface ReadRequest {
  id: string;
  functionCode: FunctionCode;
  startAddress: number;
  quantity: number;
  format: DataFormat;
  data: RegisterData[];
  timestamp: Date;
}

const FUNCTION_CODES = [
  { value: 'fc01', label: 'FC01 - Read Coils', type: 'read' },
  { value: 'fc02', label: 'FC02 - Read Discrete Inputs', type: 'read' },
  { value: 'fc03', label: 'FC03 - Read Holding Registers', type: 'read' },
  { value: 'fc04', label: 'FC04 - Read Input Registers', type: 'read' },
  { value: 'fc05', label: 'FC05 - Write Single Coil', type: 'write' },
  { value: 'fc06', label: 'FC06 - Write Single Register', type: 'write' },
  { value: 'fc15', label: 'FC15 - Write Multiple Coils', type: 'write' },
  { value: 'fc16', label: 'FC16 - Write Multiple Registers', type: 'write' },
];

const DATA_FORMATS: { value: DataFormat; label: string }[] = [
  { value: 'hex', label: 'Hexadecimal' },
  { value: 'uint16', label: 'Unsigned 16-bit' },
  { value: 'int16', label: 'Signed 16-bit' },
  { value: 'uint32', label: 'Unsigned 32-bit (2 reg)' },
  { value: 'int32', label: 'Signed 32-bit (2 reg)' },
  { value: 'float32', label: 'Float 32-bit (2 reg)' },
  { value: 'binary', label: 'Binary' },
];

const BAUD_RATES = [9600, 19200, 38400, 57600, 115200];

function ModbusClientPage() {
  const storeModbus = useConnectionStore((s) => s.modbus);
  const setStoreModbus = useConnectionStore((s) => s.setModbus);
  const location = useLocation();

  // Connection state
  const [config, setConfig] = useState<ModbusConfig>({
    type: 'tcp',
    host: storeModbus.host || '192.168.1.1',
    port: storeModbus.port || 502,
    serialPort: 'COM1',
    baudRate: 9600,
    dataBits: 8,
    stopBits: 1,
    parity: 'none',
    slaveId: storeModbus.unitId || 1,
  });

  useEffect(() => {
    const state = location.state as any;
    if (state?.host) {
      setConfig((prev) => ({ ...prev, host: state.host }));
    }
  }, []);

  useEffect(() => {
    setStoreModbus({ host: config.host, port: config.port, unitId: config.slaveId });
  }, [config.host, config.port, config.slaveId]);
  const [connectionId, setConnectionId] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [connectionError, setConnectionError] = useState<string | null>(null);

  // Read/Write state
  const [activeTab, setActiveTab] = useState<'read' | 'write' | 'scan'>('read');
  const [functionCode, setFunctionCode] = useState<FunctionCode>('fc03');
  const [startAddress, setStartAddress] = useState(0);
  const [quantity, setQuantity] = useState(10);
  const [dataFormat, setDataFormat] = useState<DataFormat>('uint16');
  const [readHistory, setReadHistory] = useState<ReadRequest[]>([]);
  const [isReading, setIsReading] = useState(false);

  // Write state
  const [writeAddress, setWriteAddress] = useState(0);
  const [writeQuantity, setWriteQuantity] = useState(5);
  const [writeRows, setWriteRows] = useState<{ address: number; value: string }[]>(
    Array.from({ length: 5 }, (_, i) => ({ address: i, value: '0' }))
  );
  const [writeStatus, setWriteStatus] = useState<string | null>(null);

  // Scan state
  const [scanStart, setScanStart] = useState(1);
  const [scanEnd, setScanEnd] = useState(247);
  const [isScanning, setIsScanning] = useState(false);
  const [scanResults, setScanResults] = useState<{ slaveId: number; responding: boolean }[]>([]);

  const isConnected = connectionId !== null;

  const handleConnect = async () => {
    setIsConnecting(true);
    setConnectionError(null);

    try {
      const result = await window.electronAPI.modbus.connect({
        type: config.type,
        host: config.type === 'tcp' ? config.host : undefined,
        port: config.type === 'tcp' ? config.port : undefined,
        serialPort: config.type === 'rtu' ? config.serialPort : undefined,
        baudRate: config.type === 'rtu' ? config.baudRate : undefined,
        slaveId: config.slaveId,
      });
      setConnectionId(result.connectionId);
    } catch (error: any) {
      setConnectionError(error.message || 'Connection failed');
    } finally {
      setIsConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    if (connectionId) {
      try {
        await window.electronAPI.modbus.disconnect(connectionId);
      } catch (error) {
        console.error('Disconnect error:', error);
      }
      setConnectionId(null);
    }
  };

  const handleRead = async () => {
    if (!connectionId) return;
    setIsReading(true);

    try {
      let result: { data: number[] | boolean[]; buffer: number[] };

      switch (functionCode) {
        case 'fc01':
          result = await window.electronAPI.modbus.readCoils(connectionId, startAddress, quantity);
          break;
        case 'fc02':
          result = await window.electronAPI.modbus.readDiscreteInputs(connectionId, startAddress, quantity);
          break;
        case 'fc03':
          result = await window.electronAPI.modbus.readHoldingRegisters(connectionId, startAddress, quantity);
          break;
        case 'fc04':
          result = await window.electronAPI.modbus.readInputRegisters(connectionId, startAddress, quantity);
          break;
        default:
          throw new Error('Invalid function code for read operation');
      }

      const registerData: RegisterData[] = result.data.map((value, idx) => ({
        address: startAddress + idx,
        value: typeof value === 'boolean' ? (value ? 1 : 0) : value,
        rawHex: typeof value === 'number' ? value.toString(16).toUpperCase().padStart(4, '0') : (value ? '0001' : '0000'),
      }));

      const request: ReadRequest = {
        id: Date.now().toString(),
        functionCode,
        startAddress,
        quantity,
        format: dataFormat,
        data: registerData,
        timestamp: new Date(),
      };

      setReadHistory((prev) => [request, ...prev.slice(0, 19)]);
    } catch (error: any) {
      console.error('Read error:', error);
      setConnectionError(error.message || 'Read failed');
    } finally {
      setIsReading(false);
    }
  };

  const regenerateWriteRows = (startAddr: number, qty: number) => {
    setWriteRows((prev) =>
      Array.from({ length: qty }, (_, i) => ({
        address: startAddr + i,
        value: prev[i]?.value ?? '0',
      }))
    );
  };

  const handleWrite = async () => {
    if (!connectionId) return;
    setWriteStatus(null);
    try {
      switch (functionCode) {
        case 'fc05':
          await window.electronAPI.modbus.writeSingleCoil(
            connectionId, writeAddress,
            writeRows[0]?.value === '1' || writeRows[0]?.value?.toLowerCase() === 'true'
          );
          break;
        case 'fc06':
          await window.electronAPI.modbus.writeSingleRegister(
            connectionId, writeAddress, parseInt(writeRows[0]?.value ?? '0', 10)
          );
          break;
        case 'fc15':
          await window.electronAPI.modbus.writeMultipleCoils(
            connectionId, writeAddress,
            writeRows.map((r) => r.value === '1' || r.value.toLowerCase() === 'true')
          );
          break;
        case 'fc16':
          await window.electronAPI.modbus.writeMultipleRegisters(
            connectionId, writeAddress,
            writeRows.map((r) => parseInt(r.value, 10) || 0)
          );
          break;
      }
      setWriteStatus('Write successful');
    } catch (error: any) {
      console.error('Write error:', error);
      setConnectionError(error.message || 'Write failed');
    }
  };

  const handleScanSlaves = async () => {
    setIsScanning(true);
    setScanResults([]);

    try {
      const results = await window.electronAPI.modbus.scanSlaves({
        type: config.type,
        host: config.type === 'tcp' ? config.host : undefined,
        port: config.type === 'tcp' ? config.port : undefined,
        serialPort: config.type === 'rtu' ? config.serialPort : undefined,
        baudRate: config.type === 'rtu' ? config.baudRate : undefined,
        startAddress: scanStart,
        endAddress: scanEnd,
      });
      setScanResults(results);
    } catch (error: any) {
      console.error('Scan error:', error);
      setConnectionError(error.message || 'Scan failed');
    } finally {
      setIsScanning(false);
    }
  };

  const formatValue = (value: number, format: DataFormat): string => {
    switch (format) {
      case 'hex':
        return '0x' + value.toString(16).toUpperCase().padStart(4, '0');
      case 'uint16':
        return value.toString();
      case 'int16':
        return (value > 32767 ? value - 65536 : value).toString();
      case 'binary':
        return value.toString(2).padStart(16, '0');
      default:
        return value.toString();
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
  };

  return (
    <div className="p-6 space-y-6">
      {/* Connection Panel */}
      <div className="card p-4">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-medium text-gray-300">Connection</h3>
          <div className="flex items-center gap-2">
            <span
              className={`w-2 h-2 rounded-full ${
                isConnected ? 'bg-green-500' : 'bg-gray-500'
              }`}
            />
            <span className="text-xs text-gray-400">
              {isConnected ? 'Connected' : 'Disconnected'}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Connection Type */}
          <div>
            <label className="block text-xs text-gray-400 mb-1">Type</label>
            <select
              value={config.type}
              onChange={(e) => setConfig({ ...config, type: e.target.value as ConnectionType })}
              className="w-full"
              disabled={isConnected}
            >
              <option value="tcp">Modbus TCP</option>
              <option value="rtu">Modbus RTU</option>
            </select>
          </div>

          {/* TCP Settings */}
          {config.type === 'tcp' && (
            <>
              <div>
                <label className="block text-xs text-gray-400 mb-1">Host</label>
                <input
                  type="text"
                  value={config.host}
                  onChange={(e) => setConfig({ ...config, host: e.target.value })}
                  placeholder="192.168.1.1"
                  className="w-full"
                  disabled={isConnected}
                />
              </div>
              <div>
                <label className="block text-xs text-gray-400 mb-1">Port</label>
                <input
                  type="number"
                  value={config.port}
                  onChange={(e) => setConfig({ ...config, port: parseInt(e.target.value) })}
                  className="w-full"
                  disabled={isConnected}
                />
              </div>
            </>
          )}

          {/* RTU Settings */}
          {config.type === 'rtu' && (
            <>
              <div>
                <label className="block text-xs text-gray-400 mb-1">Serial Port</label>
                <input
                  type="text"
                  value={config.serialPort}
                  onChange={(e) => setConfig({ ...config, serialPort: e.target.value })}
                  placeholder="COM1 or /dev/ttyUSB0"
                  className="w-full"
                  disabled={isConnected}
                />
              </div>
              <div>
                <label className="block text-xs text-gray-400 mb-1">Baud Rate</label>
                <select
                  value={config.baudRate}
                  onChange={(e) => setConfig({ ...config, baudRate: parseInt(e.target.value) })}
                  className="w-full"
                  disabled={isConnected}
                >
                  {BAUD_RATES.map((rate) => (
                    <option key={rate} value={rate}>
                      {rate}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}

          {/* Slave ID */}
          <div>
            <label className="block text-xs text-gray-400 mb-1">Slave ID</label>
            <input
              type="number"
              value={config.slaveId}
              onChange={(e) => setConfig({ ...config, slaveId: parseInt(e.target.value) })}
              min={1}
              max={247}
              className="w-full"
              disabled={isConnected}
            />
          </div>

          {/* Connect Button */}
          <div className="flex items-end">
            {!isConnected ? (
              <button
                onClick={handleConnect}
                disabled={isConnecting}
                className="btn btn-primary flex items-center gap-2 w-full justify-center"
              >
                {isConnecting ? (
                  <RefreshCw size={16} className="animate-spin" />
                ) : (
                  <Link size={16} />
                )}
                {isConnecting ? 'Connecting...' : 'Connect'}
              </button>
            ) : (
              <button
                onClick={handleDisconnect}
                className="btn btn-danger flex items-center gap-2 w-full justify-center"
              >
                <Unlink size={16} />
                Disconnect
              </button>
            )}
          </div>
        </div>

        {/* Connection Error */}
        {connectionError && (
          <div className="mt-3 p-2 bg-red-900/30 border border-red-800 rounded text-sm text-red-400">
            {connectionError}
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="tab-list">
        <button
          className={`tab ${activeTab === 'read' ? 'active' : ''}`}
          onClick={() => setActiveTab('read')}
        >
          Read Registers
        </button>
        <button
          className={`tab ${activeTab === 'write' ? 'active' : ''}`}
          onClick={() => setActiveTab('write')}
        >
          Write Registers
        </button>
        <button
          className={`tab ${activeTab === 'scan' ? 'active' : ''}`}
          onClick={() => setActiveTab('scan')}
        >
          Scan Slaves
        </button>
      </div>

      {/* Read Panel */}
      {activeTab === 'read' && (
        <div className="card p-4">
          <div className="grid grid-cols-1 md:grid-cols-5 gap-4 mb-4">
            <div>
              <label className="block text-xs text-gray-400 mb-1">Function Code</label>
              <select
                value={functionCode}
                onChange={(e) => setFunctionCode(e.target.value as FunctionCode)}
                className="w-full"
              >
                {FUNCTION_CODES.filter((fc) => fc.type === 'read').map((fc) => (
                  <option key={fc.value} value={fc.value}>
                    {fc.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-gray-400 mb-1">Start Address</label>
              <input
                type="number"
                value={startAddress}
                onChange={(e) => setStartAddress(parseInt(e.target.value) || 0)}
                min={0}
                className="w-full"
              />
            </div>
            <div>
              <label className="block text-xs text-gray-400 mb-1">Quantity</label>
              <input
                type="number"
                value={quantity}
                onChange={(e) => setQuantity(parseInt(e.target.value) || 1)}
                min={1}
                max={125}
                className="w-full"
              />
            </div>
            <div>
              <label className="block text-xs text-gray-400 mb-1">Format</label>
              <select
                value={dataFormat}
                onChange={(e) => setDataFormat(e.target.value as DataFormat)}
                className="w-full"
              >
                {DATA_FORMATS.map((fmt) => (
                  <option key={fmt.value} value={fmt.value}>
                    {fmt.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-end">
              <button
                onClick={handleRead}
                disabled={!isConnected || isReading}
                className="btn btn-primary flex items-center gap-2 w-full justify-center"
              >
                {isReading ? (
                  <RefreshCw size={16} className="animate-spin" />
                ) : (
                  <Download size={16} />
                )}
                Read
              </button>
            </div>
          </div>

          {/* Results */}
          {readHistory.length > 0 && (
            <div className="border-t border-gray-700 pt-4">
              <div className="flex items-center justify-between mb-2">
                <h4 className="text-sm text-gray-400">
                  Latest Read: {readHistory[0].functionCode.toUpperCase()} @ {readHistory[0].startAddress} ({readHistory[0].data.length} values)
                </h4>
                <span className="text-xs text-gray-500">
                  {readHistory[0].timestamp.toLocaleTimeString()}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Address</th>
                      <th>Hex</th>
                      <th>Value ({dataFormat})</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {readHistory[0].data.map((reg) => (
                      <tr key={reg.address}>
                        <td className="font-mono text-blue-400">{reg.address}</td>
                        <td className="font-mono text-gray-400">0x{reg.rawHex}</td>
                        <td className="font-mono">{formatValue(reg.value, dataFormat)}</td>
                        <td>
                          <button
                            onClick={() => copyToClipboard(reg.value.toString())}
                            className="text-gray-500 hover:text-gray-300"
                            title="Copy value"
                          >
                            <Copy size={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Write Panel */}
      {activeTab === 'write' && (
        <div className="card p-4">
          <div className="grid grid-cols-1 md:grid-cols-5 gap-4 mb-4">
            <div>
              <label className="block text-xs text-gray-400 mb-1">Function Code</label>
              <select
                value={functionCode}
                onChange={(e) => {
                  const fc = e.target.value as FunctionCode;
                  setFunctionCode(fc);
                  const single = fc === 'fc05' || fc === 'fc06';
                  regenerateWriteRows(writeAddress, single ? 1 : writeQuantity);
                }}
                className="w-full"
              >
                {FUNCTION_CODES.filter((fc) => fc.type === 'write').map((fc) => (
                  <option key={fc.value} value={fc.value}>{fc.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-gray-400 mb-1">Start Address</label>
              <input
                type="number"
                value={writeAddress}
                onChange={(e) => {
                  const addr = parseInt(e.target.value) || 0;
                  setWriteAddress(addr);
                  regenerateWriteRows(addr, functionCode === 'fc05' || functionCode === 'fc06' ? 1 : writeQuantity);
                }}
                min={0}
                className="w-full"
              />
            </div>
            {(functionCode === 'fc15' || functionCode === 'fc16') && (
              <div>
                <label className="block text-xs text-gray-400 mb-1">Quantity</label>
                <input
                  type="number"
                  value={writeQuantity}
                  onChange={(e) => {
                    const qty = Math.max(1, parseInt(e.target.value) || 1);
                    setWriteQuantity(qty);
                    regenerateWriteRows(writeAddress, qty);
                  }}
                  min={1}
                  max={125}
                  className="w-full"
                />
              </div>
            )}
            <div className="flex items-end">
              <button
                onClick={handleWrite}
                disabled={!isConnected}
                className="btn btn-success flex items-center gap-2 w-full justify-center"
              >
                <Upload size={16} />
                Write
              </button>
            </div>
          </div>

          {/* Write status */}
          {writeStatus && (
            <div className="mb-3 px-3 py-2 bg-green-900/30 border border-green-800 rounded text-sm text-green-400">
              ✓ {writeStatus}
            </div>
          )}

          {/* Editable register table */}
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Address</th>
                  <th>Hex</th>
                  <th>Value {functionCode === 'fc05' || functionCode === 'fc15' ? '(0/1)' : '(decimal)'}</th>
                </tr>
              </thead>
              <tbody>
                {writeRows.map((row, idx) => {
                  const numVal = parseInt(row.value, 10) || 0;
                  const hex = '0x' + numVal.toString(16).toUpperCase().padStart(4, '0');
                  return (
                    <tr key={row.address}>
                      <td className="font-mono text-blue-400">{row.address}</td>
                      <td className="font-mono text-gray-400">
                        {(functionCode === 'fc05' || functionCode === 'fc15')
                          ? (row.value === '1' ? '0x0001' : '0x0000')
                          : hex}
                      </td>
                      <td>
                        <input
                          type="text"
                          value={row.value}
                          onChange={(e) => {
                            const updated = [...writeRows];
                            updated[idx] = { ...updated[idx], value: e.target.value };
                            setWriteRows(updated);
                          }}
                          className="w-32 py-1 px-2 text-sm font-mono"
                          placeholder={functionCode === 'fc05' || functionCode === 'fc15' ? '0 or 1' : '0'}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Scan Panel */}
      {activeTab === 'scan' && (
        <div className="card p-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-4">
            <div>
              <label className="block text-xs text-gray-400 mb-1">Start Slave ID</label>
              <input
                type="number"
                value={scanStart}
                onChange={(e) => setScanStart(parseInt(e.target.value) || 1)}
                min={1}
                max={247}
                className="w-full"
              />
            </div>
            <div>
              <label className="block text-xs text-gray-400 mb-1">End Slave ID</label>
              <input
                type="number"
                value={scanEnd}
                onChange={(e) => setScanEnd(parseInt(e.target.value) || 247)}
                min={1}
                max={247}
                className="w-full"
              />
            </div>
            <div className="md:col-span-2 flex items-end">
              <button
                onClick={handleScanSlaves}
                disabled={isScanning}
                className="btn btn-primary flex items-center gap-2"
              >
                {isScanning ? (
                  <RefreshCw size={16} className="animate-spin" />
                ) : (
                  <Search size={16} />
                )}
                {isScanning ? 'Scanning...' : 'Scan for Slaves'}
              </button>
            </div>
          </div>

          {/* Scan Results */}
          {scanResults.length > 0 && (
            <div className="border-t border-gray-700 pt-4">
              <h4 className="text-sm text-gray-400 mb-2">
                Found {scanResults.filter((r) => r.responding).length} responding devices
              </h4>
              <div className="flex flex-wrap gap-2">
                {scanResults
                  .filter((r) => r.responding)
                  .map((result) => (
                    <button
                      key={result.slaveId}
                      onClick={() => setConfig({ ...config, slaveId: result.slaveId })}
                      className="px-3 py-1 bg-green-900/30 border border-green-700 rounded text-sm text-green-400 hover:bg-green-900/50"
                    >
                      ID: {result.slaveId}
                    </button>
                  ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default ModbusClientPage;
