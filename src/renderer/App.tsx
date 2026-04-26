import React from 'react';
import { Routes, Route, NavLink, useLocation } from 'react-router-dom';
import {
  Network,
  Cpu,
  Radio,
  Globe,
  Terminal,
  Database,
  Settings,
  FolderOpen,
  MessageSquare,
  Zap,
  Shield,
  BookOpen,
  HelpCircle,
  Activity,
} from 'lucide-react';

// Page components (we'll create these next)
import NetworkScannerPage from './pages/NetworkScanner';
import ModbusClientPage from './pages/ModbusClient';
import ModbusSimulatorPage from './pages/ModbusSimulator';
import OpcuaClientPage from './pages/OpcuaClient';
import RestClientPage from './pages/RestClient';
import PortScannerPage from './pages/PortScanner';
import DeviceInventoryPage from './pages/DeviceInventory';
import SettingsPage from './pages/Settings';
import MqttClientPage from './pages/MqttClient';
import GrpcClientPage from './pages/GrpcClient';
import DashboardPage from './pages/Dashboard';
import RawProtocolPage from './pages/RawProtocol';
import PlcnextGuidePage from './pages/PlcnextGuide';

const navItems = [
  { path: '/', icon: Network, label: 'Network Scanner', description: 'Discover devices on subnet' },
  { path: '/dashboard', icon: Activity, label: 'Live Dashboard', description: 'Monitor & write live variables' },
  { path: '/modbus', icon: Cpu, label: 'Modbus Client', description: 'TCP/RTU register access' },
  { path: '/modbus-sim', icon: Radio, label: 'Modbus Simulator', description: 'Slave device emulation' },
  { path: '/opcua', icon: Database, label: 'OPC UA Client', description: 'Browse and monitor' },
  { path: '/rest', icon: Globe, label: 'REST API', description: 'HTTP request testing' },
  { path: '/mqtt', icon: MessageSquare, label: 'MQTT Client', description: 'Subscribe, publish, Sparkplug B' },
  { path: '/grpc', icon: Zap, label: 'gRPC Client', description: 'PLCnext DataAccess testing' },
  { path: '/raw', icon: Shield, label: 'Raw Protocol', description: 'HTTPS / TLS / UDP / TCP' },
  { path: '/ports', icon: Terminal, label: 'Port Scanner', description: 'TCP/UDP port discovery' },
];

const bottomNavItems = [
  { path: '/devices', icon: FolderOpen, label: 'Device Inventory' },
  { path: '/plcnext', icon: BookOpen, label: 'PLCnext Guide' },
  { path: '/settings', icon: Settings, label: 'Settings' },
  { path: '/help', icon: HelpCircle, label: 'Help' },
];

function App() {
  const location = useLocation();

  return (
    <div className="flex h-screen bg-gray-900">
      {/* Sidebar */}
      <aside className="w-64 bg-gray-900 border-r border-gray-800 flex flex-col">
        {/* Logo/Title */}
        <div className="p-4 border-b border-gray-800">
          <h1 className="text-lg font-semibold text-white flex items-center gap-2">
            <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center">
              <Network size={18} />
            </div>
            Network ToolSuite Alpha
          </h1>
          <p className="text-xs text-gray-500 mt-1">Industrial Testing Platform</p>
        </div>

        {/* Main Navigation */}
        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          <p className="text-xs text-gray-500 uppercase tracking-wider px-3 mb-2">Tools</p>
          {navItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) =>
                `nav-item ${isActive ? 'active' : ''}`
              }
            >
              <item.icon size={18} />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium truncate">{item.label}</div>
                <div className="text-xs text-gray-500 truncate">{item.description}</div>
              </div>
            </NavLink>
          ))}
        </nav>

        {/* Bottom Navigation */}
        <div className="p-3 border-t border-gray-800 space-y-1">
          {bottomNavItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) =>
                `nav-item ${isActive ? 'active' : ''}`
              }
            >
              <item.icon size={18} />
              <span className="text-sm">{item.label}</span>
            </NavLink>
          ))}
        </div>

        {/* Version */}
        <div className="p-3 border-t border-gray-800">
          <p className="text-xs text-gray-600">Version 0.1.0</p>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col overflow-hidden">
        {/* Page Header */}
        <header className="h-14 border-b border-gray-800 flex items-center px-6 bg-gray-900/50">
          <h2 className="text-lg font-medium text-white">
            {[...navItems, ...bottomNavItems].find((i) => i.path === location.pathname)?.label ||
              'Industrial Network ToolSuite'}
          </h2>
        </header>

        {/* Page Content */}
        <div className="flex-1 overflow-auto">
          <Routes>
            <Route path="/" element={<NetworkScannerPage />} />
            <Route path="/modbus" element={<ModbusClientPage />} />
            <Route path="/modbus-sim" element={<ModbusSimulatorPage />} />
            <Route path="/opcua" element={<OpcuaClientPage />} />
            <Route path="/rest" element={<RestClientPage />} />
            <Route path="/mqtt" element={<MqttClientPage />} />
            <Route path="/grpc" element={<GrpcClientPage />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/raw" element={<RawProtocolPage />} />
            <Route path="/ports" element={<PortScannerPage />} />
            <Route path="/devices" element={<DeviceInventoryPage />} />
            <Route path="/plcnext" element={<PlcnextGuidePage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/help" element={
              <div className="flex items-center justify-center h-full">
                <p className="text-2xl font-semibold text-yellow-400">ohhhhh noooo, you're in big trouble now</p>
              </div>
            } />
          </Routes>
        </div>

        {/* Warning Footer */}
        <div className="border-t border-yellow-600/40 bg-yellow-900/20 px-6 py-2 flex items-center justify-center">
          <p className="text-xs text-yellow-500 font-medium tracking-wide">⚠ USE AT YOUR OWN RISK ⚠</p>
        </div>
      </main>
    </div>
  );
}

export default App;
