import React, { useState, useEffect, useRef } from 'react';
import { Play, Square, RefreshCw, Download, Search, ChevronDown } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useConnectionStore } from '../stores/connectionStore';

interface NetworkInterface {
  name: string;
  address: string;
  netmask: string;
  mac: string;
}

interface ScanResult {
  ip: string;
  mac?: string;
  hostname?: string;
  manufacturer?: string;
  responseTime?: number;
}

interface OpenInMenuProps {
  ip: string;
}

function OpenInMenu({ ip }: OpenInMenuProps) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const items = [
    { label: 'Modbus Client', path: '/modbus', state: { host: ip } },
    { label: 'OPC UA Client', path: '/opcua', state: { endpointUrl: `opc.tcp://${ip}:4840` } },
    { label: 'REST API', path: '/rest', state: { host: ip, url: `http://${ip}` } },
    { label: 'MQTT Client', path: '/mqtt', state: { host: ip } },
    { label: 'gRPC Client', path: '/grpc', state: { host: ip } },
    { label: 'Port Scanner', path: '/ports', state: { host: ip } },
    { label: 'Raw Protocol', path: '/raw', state: { host: ip } },
  ];

  return (
    <div ref={ref} className="relative inline-block">
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300 px-2 py-1 rounded hover:bg-gray-700"
      >
        Open In…
        <ChevronDown size={12} />
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-1 w-40 bg-gray-800 border border-gray-700 rounded shadow-lg py-1">
          {items.map((item) => (
            <button
              key={item.path}
              onClick={() => { navigate(item.path, { state: item.state }); setOpen(false); }}
              className="block w-full text-left px-3 py-1.5 text-xs text-gray-300 hover:bg-gray-700 hover:text-white"
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function NetworkScannerPage() {
  const storeScanResults = useConnectionStore((s) => s.scanResults);
  const setStoreScanResults = useConnectionStore((s) => s.setScanResults);

  const [interfaces, setInterfaces] = useState<NetworkInterface[]>([]);
  const [selectedInterface, setSelectedInterface] = useState<string>('');
  const [customSubnet, setCustomSubnet] = useState<string>('');
  const [isScanning, setIsScanning] = useState(false);
  const [results, setResults] = useState<ScanResult[]>(storeScanResults);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    // Load network interfaces on mount
    loadInterfaces();
  }, []);

  const loadInterfaces = async () => {
    try {
      const ifaces = await window.electronAPI.network.getInterfaces();
      setInterfaces(ifaces);
      if (ifaces.length > 0) {
        setSelectedInterface(ifaces[0].address);
        // Calculate subnet from interface
        const parts = ifaces[0].address.split('.');
        setCustomSubnet(`${parts[0]}.${parts[1]}.${parts[2]}.0/24`);
      }
    } catch (error) {
      console.error('Failed to load interfaces:', error);
    }
  };

  const handleInterfaceChange = (address: string) => {
    setSelectedInterface(address);
    const parts = address.split('.');
    setCustomSubnet(`${parts[0]}.${parts[1]}.${parts[2]}.0/24`);
  };

  const startScan = async () => {
    setIsScanning(true);
    setResults([]);
    setProgress(0);

    try {
      // Listen for progress updates
      window.electronAPI.on('network:scan-progress', (data: any) => {
        setProgress((prev) => prev + 1);
        if (data.status === 'found') {
          setResults((prev) => [...prev, data]);
        }
      });

      const scanResults = await window.electronAPI.network.scanSubnet(customSubnet);
      setResults(scanResults);
      setStoreScanResults(scanResults);
    } catch (error) {
      console.error('Scan failed:', error);
    } finally {
      setIsScanning(false);
      window.electronAPI.off('network:scan-progress');
    }
  };

  const stopScan = () => {
    // TODO: Implement scan cancellation
    setIsScanning(false);
  };

  const exportResults = () => {
    // TODO: Export to CSV/JSON
    console.log('Export results:', results);
  };

  return (
    <div className="p-6 space-y-6">
      {/* Configuration Panel */}
      <div className="card p-4">
        <h3 className="text-sm font-medium text-gray-300 mb-4">Scan Configuration</h3>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Interface Selection */}
          <div>
            <label className="block text-xs text-gray-400 mb-1">Network Interface</label>
            <select
              value={selectedInterface}
              onChange={(e) => handleInterfaceChange(e.target.value)}
              className="w-full"
              disabled={isScanning}
            >
              {interfaces.map((iface) => (
                <option key={iface.address} value={iface.address}>
                  {iface.name} - {iface.address}
                </option>
              ))}
            </select>
          </div>

          {/* Subnet Input */}
          <div>
            <label className="block text-xs text-gray-400 mb-1">Subnet (CIDR)</label>
            <input
              type="text"
              value={customSubnet}
              onChange={(e) => setCustomSubnet(e.target.value)}
              placeholder="192.168.1.0/24"
              className="w-full"
              disabled={isScanning}
            />
          </div>

          {/* Action Buttons */}
          <div className="flex items-end gap-2">
            {!isScanning ? (
              <button onClick={startScan} className="btn btn-primary flex items-center gap-2">
                <Play size={16} />
                Start Scan
              </button>
            ) : (
              <button onClick={stopScan} className="btn btn-danger flex items-center gap-2">
                <Square size={16} />
                Stop
              </button>
            )}
            <button onClick={loadInterfaces} className="btn btn-secondary" title="Refresh interfaces">
              <RefreshCw size={16} />
            </button>
          </div>
        </div>

        {/* Progress */}
        {isScanning && (
          <div className="mt-4">
            <div className="flex items-center justify-between text-xs text-gray-400 mb-1">
              <span>Scanning...</span>
              <span>{progress} hosts checked</span>
            </div>
            <div className="h-1 bg-gray-700 rounded-full overflow-hidden">
              <div
                className="h-full bg-blue-500 transition-all duration-300"
                style={{ width: `${Math.min((progress / 254) * 100, 100)}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Results Panel */}
      <div className="card">
        <div className="flex items-center justify-between p-4 border-b border-gray-700">
          <h3 className="text-sm font-medium text-gray-300">
            Discovered Devices ({results.length})
          </h3>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
              <input
                type="text"
                placeholder="Filter results..."
                className="pl-9 pr-3 py-1.5 text-sm w-48"
              />
            </div>
            <button
              onClick={exportResults}
              className="btn btn-secondary flex items-center gap-2"
              disabled={results.length === 0}
            >
              <Download size={16} />
              Export
            </button>
          </div>
        </div>

        {/* Results Table */}
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>IP Address</th>
                <th>MAC Address</th>
                <th>Hostname</th>
                <th>Manufacturer</th>
                <th>Response Time</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {results.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center text-gray-500 py-8">
                    {isScanning
                      ? 'Scanning network...'
                      : 'No devices found. Start a scan to discover devices.'}
                  </td>
                </tr>
              ) : (
                results.map((result, idx) => (
                  <tr key={result.ip || idx}>
                    <td className="font-mono text-blue-400">{result.ip}</td>
                    <td className="font-mono text-gray-400">{result.mac || '—'}</td>
                    <td>{result.hostname || '—'}</td>
                    <td className="text-gray-400">{result.manufacturer || '—'}</td>
                    <td className="text-gray-400">
                      {result.responseTime ? `${result.responseTime}ms` : '—'}
                    </td>
                    <td>
                      <OpenInMenu ip={result.ip} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default NetworkScannerPage;
