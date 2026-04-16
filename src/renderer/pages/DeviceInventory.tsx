import React, { useState, useEffect } from 'react';
import {
  Search,
  Plus,
  Trash2,
  Edit2,
  Download,
  Upload,
  Filter,
  RefreshCw,
  Server,
  Cpu,
  Radio,
  Globe,
  MoreVertical,
  X,
} from 'lucide-react';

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

const DEVICE_TYPES = [
  { value: 'plc', label: 'PLC', icon: Cpu },
  { value: 'hmi', label: 'HMI', icon: Server },
  { value: 'gateway', label: 'Gateway', icon: Radio },
  { value: 'sensor', label: 'Sensor', icon: Globe },
  { value: 'drive', label: 'Drive', icon: Cpu },
  { value: 'robot', label: 'Robot', icon: Server },
  { value: 'other', label: 'Other', icon: Server },
];

const PROTOCOLS = [
  'Modbus TCP',
  'Modbus RTU',
  'OPC UA',
  'PROFINET',
  'EtherNet/IP',
  'S7comm',
  'BACnet',
  'MQTT',
  'HTTP/REST',
  'Other',
];

function DeviceInventoryPage() {
  const [devices, setDevices] = useState<Device[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<string>('');
  const [filterProtocol, setFilterProtocol] = useState<string>('');

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingDevice, setEditingDevice] = useState<Device | null>(null);
  const [formData, setFormData] = useState<Partial<Device>>({});

  useEffect(() => {
    loadDevices();
  }, [filterType, filterProtocol]);

  const loadDevices = async () => {
    setIsLoading(true);
    try {
      const filter: any = {};
      if (filterType) filter.type = filterType;
      if (filterProtocol) filter.protocol = filterProtocol;

      const result = await window.electronAPI.db.getDevices(filter);
      setDevices(result);
    } catch (error) {
      console.error('Failed to load devices:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSave = async () => {
    try {
      const deviceData: Device = {
        ...editingDevice,
        ...formData,
        id: editingDevice?.id || '',
        name: formData.name || 'Unnamed Device',
        type: formData.type || 'other',
        createdAt: editingDevice?.createdAt || new Date(),
        updatedAt: new Date(),
      } as Device;

      await window.electronAPI.db.saveDevice(deviceData);
      await loadDevices();
      closeModal();
    } catch (error) {
      console.error('Failed to save device:', error);
    }
  };

  const handleDelete = async (deviceId: string) => {
    if (!confirm('Are you sure you want to delete this device?')) return;

    try {
      await window.electronAPI.db.deleteDevice(deviceId);
      await loadDevices();
    } catch (error) {
      console.error('Failed to delete device:', error);
    }
  };

  const handleExport = async () => {
    try {
      const csv = await window.electronAPI.db.exportData('csv', devices);
      const blob = new Blob([csv], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `device-inventory-${new Date().toISOString().split('T')[0]}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Export failed:', error);
    }
  };

  const openModal = (device?: Device) => {
    setEditingDevice(device || null);
    setFormData(device || {});
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingDevice(null);
    setFormData({});
  };

  const filteredDevices = devices.filter((device) => {
    if (!searchQuery) return true;
    const query = searchQuery.toLowerCase();
    return (
      device.name.toLowerCase().includes(query) ||
      device.ipAddress?.toLowerCase().includes(query) ||
      device.macAddress?.toLowerCase().includes(query) ||
      device.manufacturer?.toLowerCase().includes(query)
    );
  });

  const getDeviceIcon = (type: string) => {
    const deviceType = DEVICE_TYPES.find((t) => t.value === type);
    const Icon = deviceType?.icon || Server;
    return <Icon size={16} />;
  };

  return (
    <div className="p-6 space-y-6">
      {/* Header Actions */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          {/* Search */}
          <div className="relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search devices..."
              className="pl-9 pr-4 py-2 w-64"
            />
          </div>

          {/* Type Filter */}
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="w-40"
          >
            <option value="">All Types</option>
            {DEVICE_TYPES.map((type) => (
              <option key={type.value} value={type.value}>
                {type.label}
              </option>
            ))}
          </select>

          {/* Protocol Filter */}
          <select
            value={filterProtocol}
            onChange={(e) => setFilterProtocol(e.target.value)}
            className="w-40"
          >
            <option value="">All Protocols</option>
            {PROTOCOLS.map((protocol) => (
              <option key={protocol} value={protocol}>
                {protocol}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button onClick={loadDevices} className="btn btn-secondary" title="Refresh">
            <RefreshCw size={16} />
          </button>
          <button onClick={handleExport} className="btn btn-secondary flex items-center gap-2">
            <Download size={16} />
            Export
          </button>
          <button onClick={() => openModal()} className="btn btn-primary flex items-center gap-2">
            <Plus size={16} />
            Add Device
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-4 gap-4">
        <div className="card p-4">
          <div className="text-2xl font-semibold text-white">{devices.length}</div>
          <div className="text-xs text-gray-500">Total Devices</div>
        </div>
        <div className="card p-4">
          <div className="text-2xl font-semibold text-green-400">
            {devices.filter((d) => d.lastSeen && new Date(d.lastSeen) > new Date(Date.now() - 24 * 60 * 60 * 1000)).length}
          </div>
          <div className="text-xs text-gray-500">Online (24h)</div>
        </div>
        <div className="card p-4">
          <div className="text-2xl font-semibold text-blue-400">
            {new Set(devices.map((d) => d.type)).size}
          </div>
          <div className="text-xs text-gray-500">Device Types</div>
        </div>
        <div className="card p-4">
          <div className="text-2xl font-semibold text-purple-400">
            {new Set(devices.map((d) => d.protocol).filter(Boolean)).size}
          </div>
          <div className="text-xs text-gray-500">Protocols</div>
        </div>
      </div>

      {/* Device Table */}
      <div className="card">
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Device</th>
                <th>IP Address</th>
                <th>MAC Address</th>
                <th>Protocol</th>
                <th>Manufacturer</th>
                <th>Last Seen</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="text-center py-8">
                    <RefreshCw size={24} className="animate-spin mx-auto text-gray-500" />
                  </td>
                </tr>
              ) : filteredDevices.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center text-gray-500 py-8">
                    {searchQuery
                      ? 'No devices match your search'
                      : 'No devices in inventory. Add your first device!'}
                  </td>
                </tr>
              ) : (
                filteredDevices.map((device) => (
                  <tr key={device.id || device.name}>
                    <td>
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 bg-gray-700 rounded-lg flex items-center justify-center text-gray-400">
                          {getDeviceIcon(device.type)}
                        </div>
                        <div>
                          <div className="font-medium text-white">{device.name}</div>
                          <div className="text-xs text-gray-500">{device.model || device.type}</div>
                        </div>
                      </div>
                    </td>
                    <td className="font-mono text-blue-400">{device.ipAddress || '—'}</td>
                    <td className="font-mono text-gray-400">{device.macAddress || '—'}</td>
                    <td>
                      {device.protocol && (
                        <span className="px-2 py-0.5 bg-gray-700 rounded text-xs">
                          {device.protocol}
                        </span>
                      )}
                    </td>
                    <td className="text-gray-400">{device.manufacturer || '—'}</td>
                    <td className="text-gray-400 text-sm">
                      {device.lastSeen
                        ? new Date(device.lastSeen).toLocaleString()
                        : '—'}
                    </td>
                    <td>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => openModal(device)}
                          className="p-1.5 hover:bg-gray-700 rounded"
                          title="Edit"
                        >
                          <Edit2 size={14} className="text-gray-400" />
                        </button>
                        <button
                          onClick={() => device.id && handleDelete(device.id)}
                          className="p-1.5 hover:bg-gray-700 rounded"
                          title="Delete"
                        >
                          <Trash2 size={14} className="text-gray-400 hover:text-red-400" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-gray-800 rounded-lg w-full max-w-lg mx-4 max-h-[90vh] overflow-hidden flex flex-col">
            <div className="p-4 border-b border-gray-700 flex items-center justify-between">
              <h3 className="text-lg font-medium text-white">
                {editingDevice ? 'Edit Device' : 'Add Device'}
              </h3>
              <button
                onClick={closeModal}
                className="p-1 hover:bg-gray-700 rounded"
              >
                <X size={20} className="text-gray-400" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2">
                  <label className="block text-xs text-gray-400 mb-1">Device Name *</label>
                  <input
                    type="text"
                    value={formData.name || ''}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="My PLC"
                    className="w-full"
                  />
                </div>

                <div>
                  <label className="block text-xs text-gray-400 mb-1">Type</label>
                  <select
                    value={formData.type || 'other'}
                    onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                    className="w-full"
                  >
                    {DEVICE_TYPES.map((type) => (
                      <option key={type.value} value={type.value}>
                        {type.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-gray-400 mb-1">Protocol</label>
                  <select
                    value={formData.protocol || ''}
                    onChange={(e) => setFormData({ ...formData, protocol: e.target.value })}
                    className="w-full"
                  >
                    <option value="">Select...</option>
                    {PROTOCOLS.map((protocol) => (
                      <option key={protocol} value={protocol}>
                        {protocol}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-gray-400 mb-1">IP Address</label>
                  <input
                    type="text"
                    value={formData.ipAddress || ''}
                    onChange={(e) => setFormData({ ...formData, ipAddress: e.target.value })}
                    placeholder="192.168.1.100"
                    className="w-full font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs text-gray-400 mb-1">MAC Address</label>
                  <input
                    type="text"
                    value={formData.macAddress || ''}
                    onChange={(e) => setFormData({ ...formData, macAddress: e.target.value })}
                    placeholder="00:1A:2B:3C:4D:5E"
                    className="w-full font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs text-gray-400 mb-1">Manufacturer</label>
                  <input
                    type="text"
                    value={formData.manufacturer || ''}
                    onChange={(e) => setFormData({ ...formData, manufacturer: e.target.value })}
                    placeholder="Siemens"
                    className="w-full"
                  />
                </div>

                <div>
                  <label className="block text-xs text-gray-400 mb-1">Model</label>
                  <input
                    type="text"
                    value={formData.model || ''}
                    onChange={(e) => setFormData({ ...formData, model: e.target.value })}
                    placeholder="S7-1500"
                    className="w-full"
                  />
                </div>

                <div className="col-span-2">
                  <label className="block text-xs text-gray-400 mb-1">Notes</label>
                  <textarea
                    value={formData.notes || ''}
                    onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                    placeholder="Additional notes about this device..."
                    className="w-full h-24 resize-none"
                  />
                </div>
              </div>
            </div>

            <div className="p-4 border-t border-gray-700 flex items-center justify-end gap-2">
              <button onClick={closeModal} className="btn btn-secondary">
                Cancel
              </button>
              <button
                onClick={handleSave}
                disabled={!formData.name}
                className="btn btn-primary"
              >
                {editingDevice ? 'Save Changes' : 'Add Device'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default DeviceInventoryPage;
