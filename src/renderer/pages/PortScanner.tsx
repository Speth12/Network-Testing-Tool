import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useConnectionStore } from '../stores/connectionStore';
import {
  Play,
  Square,
  RefreshCw,
  Download,
  Send,
  Wifi,
  WifiOff,
  AlertCircle,
} from 'lucide-react';

type ScanType = 'tcp' | 'udp';
type PortStatus = 'open' | 'closed' | 'filtered';

interface PortResult {
  port: number;
  status: PortStatus;
  service?: string;
  banner?: string;
  responseTime?: number;
}

interface UdpMessage {
  id: string;
  timestamp: Date;
  direction: 'sent' | 'received';
  host: string;
  port: number;
  data: string;
  hex: string;
}

const COMMON_PORTS = [
  { port: 21, name: 'FTP' },
  { port: 22, name: 'SSH' },
  { port: 23, name: 'Telnet' },
  { port: 25, name: 'SMTP' },
  { port: 53, name: 'DNS' },
  { port: 80, name: 'HTTP' },
  { port: 102, name: 'S7comm' },
  { port: 443, name: 'HTTPS' },
  { port: 502, name: 'Modbus' },
  { port: 4840, name: 'OPC UA' },
  { port: 8080, name: 'HTTP Alt' },
  { port: 44818, name: 'EtherNet/IP' },
];

const INDUSTRIAL_PORTS = [
  { port: 102, name: 'ISO-TSAP (S7)' },
  { port: 502, name: 'Modbus TCP' },
  { port: 2222, name: 'EtherNet/IP' },
  { port: 4840, name: 'OPC UA' },
  { port: 18245, name: 'GE SRTP' },
  { port: 20000, name: 'DNP3' },
  { port: 34962, name: 'PROFINET RT' },
  { port: 34963, name: 'PROFINET RT' },
  { port: 34964, name: 'PROFINET RT' },
  { port: 44818, name: 'EtherNet/IP' },
  { port: 47808, name: 'BACnet' },
  { port: 48898, name: 'PROFINET DCP' },
];

function PortScannerPage() {
  const storePortScanner = useConnectionStore((s) => s.portScanner);
  const setStorePortScanner = useConnectionStore((s) => s.setPortScanner);
  const location = useLocation();

  // Scan config
  const [host, setHost] = useState(storePortScanner.host || '192.168.1.1');

  useEffect(() => {
    const state = location.state as any;
    if (state?.host) setHost(state.host);
  }, []);

  useEffect(() => {
    setStorePortScanner({ host });
  }, [host]);
  const [portRange, setPortRange] = useState('1-1024');
  const [scanType, setScanType] = useState<ScanType>('tcp');
  const [timeout, setTimeout] = useState(2000);

  // Scan state
  const [isScanning, setIsScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState(0);
  const [scanResults, setScanResults] = useState<PortResult[]>([]);

  // UDP Testing
  const [udpHost, setUdpHost] = useState(storePortScanner.host || '192.168.1.1');
  const [udpPort, setUdpPort] = useState(502);
  const [udpMessage, setUdpMessage] = useState('');
  const [udpHexMode, setUdpHexMode] = useState(false);
  const [udpHistory, setUdpHistory] = useState<UdpMessage[]>([]);

  // Tab state
  const [activeTab, setActiveTab] = useState<'scan' | 'udp'>('scan');

  const parsePortRange = (range: string): number[] => {
    const ports: number[] = [];
    const parts = range.split(',').map((p) => p.trim());

    for (const part of parts) {
      if (part.includes('-')) {
        const [start, end] = part.split('-').map(Number);
        for (let i = start; i <= end; i++) {
          if (i >= 1 && i <= 65535) ports.push(i);
        }
      } else {
        const port = Number(part);
        if (port >= 1 && port <= 65535) ports.push(port);
      }
    }

    return [...new Set(ports)].sort((a, b) => a - b);
  };

  const handleScan = async () => {
    const ports = parsePortRange(portRange);
    if (ports.length === 0) return;

    setIsScanning(true);
    setScanProgress(0);
    setScanResults([]);

    try {
      const results = await window.electronAPI.network.portScan(host, ports);
      setScanResults(
        results.map((r: any) => ({
          port: r.port,
          status: r.open ? 'open' : 'closed',
          service: r.service,
          responseTime: r.responseTime,
        }))
      );
    } catch (error) {
      console.error('Scan failed:', error);
    } finally {
      setIsScanning(false);
      setScanProgress(100);
    }
  };

  const handleQuickScan = (ports: { port: number; name: string }[]) => {
    setPortRange(ports.map((p) => p.port).join(','));
  };

  const handleSendUdp = async () => {
    const messageData = udpHexMode
      ? udpMessage.replace(/\s/g, '')
      : udpMessage;

    const newMessage: UdpMessage = {
      id: Date.now().toString(),
      timestamp: new Date(),
      direction: 'sent',
      host: udpHost,
      port: udpPort,
      data: udpMessage,
      hex: udpHexMode
        ? messageData
        : Array.from(new TextEncoder().encode(udpMessage))
            .map((b) => b.toString(16).padStart(2, '0'))
            .join(' '),
    };

    setUdpHistory((prev) => [newMessage, ...prev]);

    // In a real implementation, this would send via IPC
    // For now, we'll simulate a response
    // await window.electronAPI.network.sendUdp(udpHost, udpPort, messageData, udpHexMode);
  };

  const getStatusIcon = (status: PortStatus) => {
    switch (status) {
      case 'open':
        return <Wifi size={14} className="text-green-400" />;
      case 'closed':
        return <WifiOff size={14} className="text-gray-500" />;
      case 'filtered':
        return <AlertCircle size={14} className="text-yellow-400" />;
    }
  };

  const getStatusColor = (status: PortStatus) => {
    switch (status) {
      case 'open':
        return 'text-green-400';
      case 'closed':
        return 'text-gray-500';
      case 'filtered':
        return 'text-yellow-400';
    }
  };

  const openPorts = scanResults.filter((r) => r.status === 'open');

  return (
    <div className="p-6 space-y-6">
      {/* Tabs */}
      <div className="tab-list">
        <button
          className={`tab ${activeTab === 'scan' ? 'active' : ''}`}
          onClick={() => setActiveTab('scan')}
        >
          Port Scanner
        </button>
        <button
          className={`tab ${activeTab === 'udp' ? 'active' : ''}`}
          onClick={() => setActiveTab('udp')}
        >
          UDP Testing
        </button>
      </div>

      {/* Port Scanner Tab */}
      {activeTab === 'scan' && (
        <>
          {/* Configuration Panel */}
          <div className="card p-4">
            <h3 className="text-sm font-medium text-gray-300 mb-4">Scan Configuration</h3>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs text-gray-400 mb-1">Target Host</label>
                <input
                  type="text"
                  value={host}
                  onChange={(e) => setHost(e.target.value)}
                  placeholder="192.168.1.1"
                  className="w-full"
                  disabled={isScanning}
                />
              </div>

              <div>
                <label className="block text-xs text-gray-400 mb-1">Port Range</label>
                <input
                  type="text"
                  value={portRange}
                  onChange={(e) => setPortRange(e.target.value)}
                  placeholder="1-1024, 8080"
                  className="w-full font-mono"
                  disabled={isScanning}
                />
              </div>

              <div>
                <label className="block text-xs text-gray-400 mb-1">Scan Type</label>
                <select
                  value={scanType}
                  onChange={(e) => setScanType(e.target.value as ScanType)}
                  className="w-full"
                  disabled={isScanning}
                >
                  <option value="tcp">TCP Connect</option>
                  <option value="udp">UDP</option>
                </select>
              </div>

              <div className="flex items-end">
                {!isScanning ? (
                  <button
                    onClick={handleScan}
                    disabled={!host || !portRange}
                    className="btn btn-primary flex items-center gap-2 w-full justify-center"
                  >
                    <Play size={16} />
                    Start Scan
                  </button>
                ) : (
                  <button
                    onClick={() => setIsScanning(false)}
                    className="btn btn-danger flex items-center gap-2 w-full justify-center"
                  >
                    <Square size={16} />
                    Stop
                  </button>
                )}
              </div>
            </div>

            {/* Quick Scan Buttons */}
            <div className="mt-4 pt-4 border-t border-gray-700">
              <p className="text-xs text-gray-500 mb-2">Quick Scan Presets:</p>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => handleQuickScan(COMMON_PORTS)}
                  className="btn btn-secondary text-xs py-1"
                  disabled={isScanning}
                >
                  Common Ports
                </button>
                <button
                  onClick={() => handleQuickScan(INDUSTRIAL_PORTS)}
                  className="btn btn-secondary text-xs py-1"
                  disabled={isScanning}
                >
                  Industrial Ports
                </button>
                <button
                  onClick={() => setPortRange('1-100')}
                  className="btn btn-secondary text-xs py-1"
                  disabled={isScanning}
                >
                  1-100
                </button>
                <button
                  onClick={() => setPortRange('1-1024')}
                  className="btn btn-secondary text-xs py-1"
                  disabled={isScanning}
                >
                  1-1024
                </button>
                <button
                  onClick={() => setPortRange('1-65535')}
                  className="btn btn-secondary text-xs py-1"
                  disabled={isScanning}
                >
                  All Ports
                </button>
              </div>
            </div>

            {/* Progress */}
            {isScanning && (
              <div className="mt-4">
                <div className="flex items-center justify-between text-xs text-gray-400 mb-1">
                  <span>Scanning {host}...</span>
                  <span>{Math.round(scanProgress)}%</span>
                </div>
                <div className="h-1 bg-gray-700 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-500 transition-all duration-300"
                    style={{ width: `${scanProgress}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Results Panel */}
          <div className="card">
            <div className="flex items-center justify-between p-4 border-b border-gray-700">
              <h3 className="text-sm font-medium text-gray-300">
                Scan Results
                {scanResults.length > 0 && (
                  <span className="ml-2 text-gray-500">
                    ({openPorts.length} open / {scanResults.length} scanned)
                  </span>
                )}
              </h3>
              <button
                className="btn btn-secondary flex items-center gap-2"
                disabled={scanResults.length === 0}
              >
                <Download size={16} />
                Export
              </button>
            </div>

            {/* Summary */}
            {scanResults.length > 0 && (
              <div className="p-4 border-b border-gray-700 bg-gray-800/30">
                <div className="grid grid-cols-3 gap-4 text-center">
                  <div>
                    <div className="text-2xl font-semibold text-green-400">{openPorts.length}</div>
                    <div className="text-xs text-gray-500">Open</div>
                  </div>
                  <div>
                    <div className="text-2xl font-semibold text-gray-400">
                      {scanResults.filter((r) => r.status === 'closed').length}
                    </div>
                    <div className="text-xs text-gray-500">Closed</div>
                  </div>
                  <div>
                    <div className="text-2xl font-semibold text-yellow-400">
                      {scanResults.filter((r) => r.status === 'filtered').length}
                    </div>
                    <div className="text-xs text-gray-500">Filtered</div>
                  </div>
                </div>
              </div>
            )}

            {/* Results Table */}
            <div className="overflow-x-auto max-h-96">
              <table className="data-table">
                <thead className="sticky top-0 bg-gray-800">
                  <tr>
                    <th>Port</th>
                    <th>Status</th>
                    <th>Service</th>
                    <th>Response Time</th>
                    <th>Banner</th>
                  </tr>
                </thead>
                <tbody>
                  {scanResults.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="text-center text-gray-500 py-8">
                        {isScanning
                          ? 'Scanning ports...'
                          : 'Configure target and ports, then click Start Scan'}
                      </td>
                    </tr>
                  ) : (
                    scanResults
                      .filter((r) => r.status === 'open')
                      .concat(scanResults.filter((r) => r.status !== 'open'))
                      .map((result) => (
                        <tr key={result.port}>
                          <td className="font-mono text-blue-400">{result.port}</td>
                          <td>
                            <span className={`flex items-center gap-2 ${getStatusColor(result.status)}`}>
                              {getStatusIcon(result.status)}
                              {result.status.toUpperCase()}
                            </span>
                          </td>
                          <td className="text-gray-400">{result.service || '—'}</td>
                          <td className="text-gray-400">
                            {result.responseTime ? `${result.responseTime}ms` : '—'}
                          </td>
                          <td className="font-mono text-xs text-gray-500 truncate max-w-xs">
                            {result.banner || '—'}
                          </td>
                        </tr>
                      ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* UDP Testing Tab */}
      {activeTab === 'udp' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Send Panel */}
          <div className="card p-4">
            <h3 className="text-sm font-medium text-gray-300 mb-4">Send UDP Packet</h3>

            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-gray-400 mb-1">Target Host</label>
                  <input
                    type="text"
                    value={udpHost}
                    onChange={(e) => setUdpHost(e.target.value)}
                    placeholder="192.168.1.1"
                    className="w-full"
                  />
                </div>
                <div>
                  <label className="block text-xs text-gray-400 mb-1">Port</label>
                  <input
                    type="number"
                    value={udpPort}
                    onChange={(e) => setUdpPort(parseInt(e.target.value) || 0)}
                    min={1}
                    max={65535}
                    className="w-full"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs text-gray-400">Message</label>
                  <label className="flex items-center gap-2 text-xs text-gray-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={udpHexMode}
                      onChange={(e) => setUdpHexMode(e.target.checked)}
                      className="rounded"
                    />
                    Hex Mode
                  </label>
                </div>
                <textarea
                  value={udpMessage}
                  onChange={(e) => setUdpMessage(e.target.value)}
                  placeholder={udpHexMode ? '00 01 00 00 00 06 01 03 00 00 00 0A' : 'Enter message...'}
                  className="w-full h-32 font-mono text-sm resize-none"
                />
              </div>

              <button
                onClick={handleSendUdp}
                disabled={!udpHost || !udpPort || !udpMessage}
                className="btn btn-primary flex items-center gap-2 w-full justify-center"
              >
                <Send size={16} />
                Send Packet
              </button>
            </div>

            {/* Quick Commands */}
            <div className="mt-4 pt-4 border-t border-gray-700">
              <p className="text-xs text-gray-500 mb-2">Quick Commands:</p>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => {
                    setUdpHexMode(true);
                    setUdpMessage('00 01 00 00 00 06 01 03 00 00 00 0A');
                  }}
                  className="btn btn-secondary text-xs py-1"
                >
                  Modbus Read
                </button>
                <button
                  onClick={() => {
                    setUdpHexMode(false);
                    setUdpMessage('PING');
                  }}
                  className="btn btn-secondary text-xs py-1"
                >
                  PING
                </button>
              </div>
            </div>
          </div>

          {/* History Panel */}
          <div className="card flex flex-col">
            <div className="p-4 border-b border-gray-700 flex items-center justify-between">
              <h3 className="text-sm font-medium text-gray-300">Packet History</h3>
              <button
                onClick={() => setUdpHistory([])}
                className="text-xs text-gray-500 hover:text-gray-300"
              >
                Clear
              </button>
            </div>

            <div className="flex-1 overflow-auto max-h-96 divide-y divide-gray-800">
              {udpHistory.length === 0 ? (
                <div className="p-4 text-center text-gray-500 text-sm">
                  No packets sent yet
                </div>
              ) : (
                udpHistory.map((msg) => (
                  <div key={msg.id} className="p-3">
                    <div className="flex items-center justify-between mb-1">
                      <span
                        className={`text-xs px-1.5 py-0.5 rounded ${
                          msg.direction === 'sent'
                            ? 'bg-blue-900/50 text-blue-400'
                            : 'bg-green-900/50 text-green-400'
                        }`}
                      >
                        {msg.direction === 'sent' ? '→ SENT' : '← RECV'}
                      </span>
                      <span className="text-xs text-gray-500">
                        {msg.timestamp.toLocaleTimeString()}
                      </span>
                    </div>
                    <div className="text-xs text-gray-400 mb-1">
                      {msg.host}:{msg.port}
                    </div>
                    <div className="font-mono text-xs bg-gray-800 p-2 rounded">
                      <div className="text-gray-300 mb-1">{msg.data}</div>
                      <div className="text-gray-500">{msg.hex}</div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default PortScannerPage;
