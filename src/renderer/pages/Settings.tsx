import React, { useState, useEffect } from 'react';
import {
  Save,
  RefreshCw,
  Moon,
  Sun,
  Monitor,
  Database,
  Wifi,
  Info,
  FolderOpen,
  Trash2,
} from 'lucide-react';

interface AppSettings {
  theme: 'light' | 'dark' | 'system';
  defaultTimeout: number;
  defaultModbusPort: number;
  defaultOpcuaPort: number;
  autoSaveDevices: boolean;
  maxScanThreads: number;
  logLevel: 'debug' | 'info' | 'warn' | 'error';
  dataRetentionDays: number;
}

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  defaultTimeout: 5000,
  defaultModbusPort: 502,
  defaultOpcuaPort: 4840,
  autoSaveDevices: true,
  maxScanThreads: 50,
  logLevel: 'info',
  dataRetentionDays: 30,
};

function SettingsPage() {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [hasChanges, setHasChanges] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // App info
  const [appInfo] = useState({
    version: '0.1.0',
    electron: '29.0.1',
    node: '20.x',
    platform: 'darwin', // Would be detected at runtime
    arch: 'arm64',
  });

  // Database stats
  const [dbStats, setDbStats] = useState({
    devices: 0,
    projects: 0,
    scanHistory: 0,
    dbSize: '0 KB',
  });

  useEffect(() => {
    loadSettings();
    loadDbStats();
  }, []);

  const loadSettings = async () => {
    // In a real app, this would load from electron-store
    // const stored = await window.electronAPI.settings.get();
    // setSettings(stored);
  };

  const loadDbStats = async () => {
    try {
      const devices = await window.electronAPI.db.getDevices();
      const projects = await window.electronAPI.db.getProjects();
      setDbStats({
        devices: devices.length,
        projects: projects.length,
        scanHistory: 0, // Would query scan_history table
        dbSize: '128 KB', // Would calculate actual size
      });
    } catch (error) {
      console.error('Failed to load DB stats:', error);
    }
  };

  const handleChange = (key: keyof AppSettings, value: any) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
    setHasChanges(true);
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      // await window.electronAPI.settings.save(settings);
      setHasChanges(false);
    } catch (error) {
      console.error('Failed to save settings:', error);
    } finally {
      setIsSaving(false);
    }
  };

  const handleReset = () => {
    if (confirm('Reset all settings to defaults?')) {
      setSettings(DEFAULT_SETTINGS);
      setHasChanges(true);
    }
  };

  const handleClearData = async (type: 'devices' | 'projects' | 'all') => {
    const messages = {
      devices: 'Delete all devices from the inventory?',
      projects: 'Delete all saved projects?',
      all: 'Delete ALL data? This cannot be undone.',
    };

    if (!confirm(messages[type])) return;

    try {
      // Would call appropriate DB clear methods
      await loadDbStats();
    } catch (error) {
      console.error('Failed to clear data:', error);
    }
  };

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      {/* Save Banner */}
      {hasChanges && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-blue-600 text-white px-6 py-3 rounded-lg shadow-lg flex items-center gap-4 z-50">
          <span>You have unsaved changes</span>
          <button
            onClick={handleSave}
            disabled={isSaving}
            className="btn bg-white text-blue-600 hover:bg-gray-100 flex items-center gap-2"
          >
            {isSaving ? (
              <RefreshCw size={16} className="animate-spin" />
            ) : (
              <Save size={16} />
            )}
            Save
          </button>
        </div>
      )}

      {/* Appearance */}
      <div className="card p-4">
        <h3 className="text-sm font-medium text-gray-300 mb-4 flex items-center gap-2">
          <Monitor size={16} />
          Appearance
        </h3>

        <div className="space-y-4">
          <div>
            <label className="block text-xs text-gray-400 mb-2">Theme</label>
            <div className="flex gap-2">
              {[
                { value: 'light', icon: Sun, label: 'Light' },
                { value: 'dark', icon: Moon, label: 'Dark' },
                { value: 'system', icon: Monitor, label: 'System' },
              ].map((option) => (
                <button
                  key={option.value}
                  onClick={() => handleChange('theme', option.value)}
                  className={`flex items-center gap-2 px-4 py-2 rounded-lg border transition-colors ${
                    settings.theme === option.value
                      ? 'border-blue-500 bg-blue-500/10 text-blue-400'
                      : 'border-gray-700 hover:border-gray-600'
                  }`}
                >
                  <option.icon size={16} />
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Network Defaults */}
      <div className="card p-4">
        <h3 className="text-sm font-medium text-gray-300 mb-4 flex items-center gap-2">
          <Wifi size={16} />
          Network Defaults
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-gray-400 mb-1">Connection Timeout (ms)</label>
            <input
              type="number"
              value={settings.defaultTimeout}
              onChange={(e) => handleChange('defaultTimeout', parseInt(e.target.value))}
              min={1000}
              max={60000}
              step={1000}
              className="w-full"
            />
          </div>

          <div>
            <label className="block text-xs text-gray-400 mb-1">Max Scan Threads</label>
            <input
              type="number"
              value={settings.maxScanThreads}
              onChange={(e) => handleChange('maxScanThreads', parseInt(e.target.value))}
              min={1}
              max={500}
              className="w-full"
            />
          </div>

          <div>
            <label className="block text-xs text-gray-400 mb-1">Default Modbus Port</label>
            <input
              type="number"
              value={settings.defaultModbusPort}
              onChange={(e) => handleChange('defaultModbusPort', parseInt(e.target.value))}
              className="w-full"
            />
          </div>

          <div>
            <label className="block text-xs text-gray-400 mb-1">Default OPC UA Port</label>
            <input
              type="number"
              value={settings.defaultOpcuaPort}
              onChange={(e) => handleChange('defaultOpcuaPort', parseInt(e.target.value))}
              className="w-full"
            />
          </div>
        </div>
      </div>

      {/* Data Management */}
      <div className="card p-4">
        <h3 className="text-sm font-medium text-gray-300 mb-4 flex items-center gap-2">
          <Database size={16} />
          Data Management
        </h3>

        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <label className="text-sm text-gray-300">Auto-save discovered devices</label>
              <p className="text-xs text-gray-500">
                Automatically add devices found during scans to inventory
              </p>
            </div>
            <button
              onClick={() => handleChange('autoSaveDevices', !settings.autoSaveDevices)}
              className={`w-12 h-6 rounded-full transition-colors relative ${
                settings.autoSaveDevices ? 'bg-blue-600' : 'bg-gray-600'
              }`}
            >
              <span
                className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-transform ${
                  settings.autoSaveDevices ? 'left-7' : 'left-1'
                }`}
              />
            </button>
          </div>

          <div>
            <label className="block text-xs text-gray-400 mb-1">Data Retention (days)</label>
            <input
              type="number"
              value={settings.dataRetentionDays}
              onChange={(e) => handleChange('dataRetentionDays', parseInt(e.target.value))}
              min={7}
              max={365}
              className="w-48"
            />
          </div>

          <div>
            <label className="block text-xs text-gray-400 mb-1">Log Level</label>
            <select
              value={settings.logLevel}
              onChange={(e) => handleChange('logLevel', e.target.value)}
              className="w-48"
            >
              <option value="debug">Debug</option>
              <option value="info">Info</option>
              <option value="warn">Warning</option>
              <option value="error">Error</option>
            </select>
          </div>

          {/* Database Stats */}
          <div className="pt-4 border-t border-gray-700">
            <p className="text-xs text-gray-500 mb-3">Database Statistics</p>
            <div className="grid grid-cols-4 gap-4 text-center">
              <div>
                <div className="text-xl font-semibold text-white">{dbStats.devices}</div>
                <div className="text-xs text-gray-500">Devices</div>
              </div>
              <div>
                <div className="text-xl font-semibold text-white">{dbStats.projects}</div>
                <div className="text-xs text-gray-500">Projects</div>
              </div>
              <div>
                <div className="text-xl font-semibold text-white">{dbStats.scanHistory}</div>
                <div className="text-xs text-gray-500">Scan Records</div>
              </div>
              <div>
                <div className="text-xl font-semibold text-white">{dbStats.dbSize}</div>
                <div className="text-xs text-gray-500">DB Size</div>
              </div>
            </div>
          </div>

          {/* Danger Zone */}
          <div className="pt-4 border-t border-gray-700">
            <p className="text-xs text-red-400 mb-3">Danger Zone</p>
            <div className="flex gap-2">
              <button
                onClick={() => handleClearData('devices')}
                className="btn btn-secondary text-xs"
              >
                Clear Devices
              </button>
              <button
                onClick={() => handleClearData('projects')}
                className="btn btn-secondary text-xs"
              >
                Clear Projects
              </button>
              <button
                onClick={() => handleClearData('all')}
                className="btn btn-danger text-xs flex items-center gap-1"
              >
                <Trash2 size={12} />
                Clear All Data
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* About */}
      <div className="card p-4">
        <h3 className="text-sm font-medium text-gray-300 mb-4 flex items-center gap-2">
          <Info size={16} />
          About
        </h3>

        <div className="space-y-3">
          <div className="flex items-center justify-between text-sm">
            <span className="text-gray-400">Version</span>
            <span className="text-white">{appInfo.version}</span>
          </div>
          <div className="flex items-center justify-between text-sm">
            <span className="text-gray-400">Electron</span>
            <span className="text-gray-300">{appInfo.electron}</span>
          </div>
          <div className="flex items-center justify-between text-sm">
            <span className="text-gray-400">Node.js</span>
            <span className="text-gray-300">{appInfo.node}</span>
          </div>
          <div className="flex items-center justify-between text-sm">
            <span className="text-gray-400">Platform</span>
            <span className="text-gray-300">
              {appInfo.platform} ({appInfo.arch})
            </span>
          </div>

          <div className="pt-4 border-t border-gray-700">
            <p className="text-xs text-gray-500">
              Industrial Network ToolSuite — A unified platform for testing and
              debugging industrial network protocols including Modbus, OPC UA,
              PROFINET, and more.
            </p>
          </div>

          <div className="flex gap-4 text-xs">
            <a href="#" className="text-blue-400 hover:underline">
              Documentation
            </a>
            <a href="#" className="text-blue-400 hover:underline">
              Report Issue
            </a>
            <a href="#" className="text-blue-400 hover:underline">
              License
            </a>
          </div>
        </div>
      </div>

      {/* Reset */}
      <div className="flex justify-end">
        <button onClick={handleReset} className="btn btn-secondary">
          Reset to Defaults
        </button>
      </div>
    </div>
  );
}

export default SettingsPage;
