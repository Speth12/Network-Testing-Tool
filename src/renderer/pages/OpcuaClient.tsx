import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useConnectionStore } from '../stores/connectionStore';
import {
  Link,
  Unlink,
  RefreshCw,
  ChevronRight,
  ChevronDown,
  Folder,
  File,
  Eye,
  EyeOff,
  Play,
  Search,
  Edit3,
  Check,
  X,
  Copy,
} from 'lucide-react';

interface OpcuaConfig {
  endpointUrl: string;
  securityMode: 'None' | 'Sign' | 'SignAndEncrypt';
  username: string;
  password: string;
}

interface BrowseNode {
  nodeId: string;
  browseName: string;
  displayName: string;
  nodeClass: number;
  typeDefinition?: string;
  children?: BrowseNode[];
  expanded?: boolean;
  loading?: boolean;
}

interface MonitoredItem {
  nodeId: string;
  displayName: string;
  value: any;
  dataType: string;
  statusCode: string;
  timestamp: Date;
}

interface Endpoint {
  endpointUrl: string;
  securityMode: string;
  securityPolicy: string;
}

const NODE_CLASS_NAMES: Record<number, string> = {
  1: 'Object',
  2: 'Variable',
  4: 'Method',
  8: 'ObjectType',
  16: 'VariableType',
  32: 'ReferenceType',
  64: 'DataType',
  128: 'View',
};

function OpcuaClientPage() {
  const storeOpcua = useConnectionStore((s) => s.opcua);
  const setStoreOpcua = useConnectionStore((s) => s.setOpcua);
  const location = useLocation();

  const [config, setConfig] = useState<OpcuaConfig>({
    endpointUrl: storeOpcua.endpointUrl || 'opc.tcp://localhost:4840',
    securityMode: 'None',
    username: '',
    password: '',
  });

  useEffect(() => {
    const state = location.state as any;
    if (state?.endpointUrl) {
      setConfig((prev) => ({ ...prev, endpointUrl: state.endpointUrl }));
    } else if (state?.host) {
      setConfig((prev) => ({ ...prev, endpointUrl: `opc.tcp://${state.host}:4840` }));
    }
  }, []);

  useEffect(() => {
    setStoreOpcua({ endpointUrl: config.endpointUrl });
  }, [config.endpointUrl]);

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [connectionError, setConnectionError] = useState<string | null>(null);

  // Discovery
  const [endpoints, setEndpoints] = useState<Endpoint[]>([]);
  const [isDiscovering, setIsDiscovering] = useState(false);

  // Browse
  const [browseTree, setBrowseTree] = useState<BrowseNode[]>([]);
  const [selectedNode, setSelectedNode] = useState<BrowseNode | null>(null);

  // Monitor
  const [monitoredItems, setMonitoredItems] = useState<MonitoredItem[]>([]);
  const [subscriptionId, setSubscriptionId] = useState<string | null>(null);

  // Tabs
  const [activeTab, setActiveTab] = useState<'browse' | 'monitor' | 'attributes'>('browse');

  // Write
  const [writeNodeId, setWriteNodeId] = useState<string | null>(null);
  const [writeValue, setWriteValue] = useState('');
  const [writeStatus, setWriteStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const [isWriting, setIsWriting] = useState(false);
  const [copiedNodeId, setCopiedNodeId] = useState<string | null>(null);

  const isConnected = sessionId !== null;

  useEffect(() => {
    // Listen for data changes
    window.electronAPI.on('opcua:data-change', (data: any) => {
      setMonitoredItems((prev) =>
        prev.map((item) =>
          item.nodeId === data.nodeId
            ? {
                ...item,
                value: data.value,
                dataType: data.dataType,
                statusCode: data.statusCode,
                timestamp: new Date(data.timestamp),
              }
            : item
        )
      );
    });

    return () => {
      window.electronAPI.off('opcua:data-change');
    };
  }, []);

  const handleDiscover = async () => {
    setIsDiscovering(true);
    setEndpoints([]);
    setConnectionError(null);

    try {
      const discoveredEndpoints = await window.electronAPI.opcua.discover(config.endpointUrl);
      setEndpoints(discoveredEndpoints);
    } catch (error: any) {
      setConnectionError(error.message || 'Discovery failed');
    } finally {
      setIsDiscovering(false);
    }
  };

  const handleConnect = async () => {
    setIsConnecting(true);
    setConnectionError(null);

    try {
      const result = await window.electronAPI.opcua.connect({
        endpointUrl: config.endpointUrl,
        securityMode: config.securityMode,
        username: config.username || undefined,
        password: config.password || undefined,
      });

      setSessionId(result.sessionId);

      // Initial browse of root
      const rootNodes = await window.electronAPI.opcua.browse(result.sessionId, 'i=84');
      setBrowseTree(
        rootNodes.map((node: any) => ({
          ...node,
          expanded: false,
          children: undefined,
        }))
      );
    } catch (error: any) {
      setConnectionError(error.message || 'Connection failed');
    } finally {
      setIsConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    if (sessionId) {
      try {
        await window.electronAPI.opcua.disconnect(sessionId);
      } catch (error) {
        console.error('Disconnect error:', error);
      }
      setSessionId(null);
      setBrowseTree([]);
      setMonitoredItems([]);
      setSelectedNode(null);
    }
  };

  const handleNodeExpand = async (node: BrowseNode, path: number[]) => {
    if (!sessionId) return;

    // Toggle if already has children
    if (node.children) {
      updateNodeInTree(path, { ...node, expanded: !node.expanded });
      return;
    }

    // Load children
    updateNodeInTree(path, { ...node, loading: true });

    try {
      const children = await window.electronAPI.opcua.browse(sessionId, node.nodeId);
      updateNodeInTree(path, {
        ...node,
        expanded: true,
        loading: false,
        children: children.map((child: any) => ({
          ...child,
          expanded: false,
          children: undefined,
        })),
      });
    } catch (error) {
      console.error('Browse error:', error);
      updateNodeInTree(path, { ...node, loading: false });
    }
  };

  const updateNodeInTree = (path: number[], newNode: BrowseNode) => {
    setBrowseTree((prev) => {
      const newTree = [...prev];
      let current: BrowseNode[] = newTree;

      for (let i = 0; i < path.length - 1; i++) {
        current = current[path[i]].children || [];
      }

      current[path[path.length - 1]] = newNode;
      return newTree;
    });
  };

  const handleNodeSelect = async (node: BrowseNode) => {
    setSelectedNode(node);

    // If it's a variable, read its value
    if (sessionId && node.nodeClass === 2) {
      try {
        const values = await window.electronAPI.opcua.read(sessionId, [node.nodeId]);
        if (values.length > 0) {
          setSelectedNode({
            ...node,
            ...values[0],
          } as any);
        }
      } catch (error) {
        console.error('Read error:', error);
      }
    }
  };

  const handleAddToMonitor = async (node: BrowseNode) => {
    if (!sessionId || node.nodeClass !== 2) return;

    // Check if already monitored
    if (monitoredItems.some((item) => item.nodeId === node.nodeId)) return;

    // Create subscription if needed
    let subId = subscriptionId;
    if (!subId) {
      const result = await window.electronAPI.opcua.subscribe(sessionId, [node.nodeId], 1000);
      subId = result.subscriptionId;
      setSubscriptionId(subId);
    } else {
      // Add to existing subscription (simplified - would need proper implementation)
      await window.electronAPI.opcua.subscribe(sessionId, [node.nodeId], 1000);
    }

    setMonitoredItems((prev) => [
      ...prev,
      {
        nodeId: node.nodeId,
        displayName: node.displayName,
        value: undefined,
        dataType: '',
        statusCode: 'Pending',
        timestamp: new Date(),
      },
    ]);
  };

  const handleRemoveFromMonitor = (nodeId: string) => {
    setMonitoredItems((prev) => prev.filter((item) => item.nodeId !== nodeId));
  };

  const handleWrite = async () => {
    if (!sessionId || !writeNodeId) return;
    setIsWriting(true);
    setWriteStatus(null);
    try {
      // Look up the known dataType for this node from monitored items
      const knownDataType = monitoredItems.find((i) => i.nodeId === writeNodeId)?.dataType
        ?? selectedNode?.dataType;

      // Coerce value to match the known dataType
      let coerced: any = writeValue;
      if (knownDataType === 'Boolean') {
        coerced = writeValue === '1' || writeValue.toLowerCase() === 'true';
      } else if (knownDataType && ['Int16','UInt16','Int32','UInt32','Byte','SByte'].includes(knownDataType)) {
        coerced = parseInt(writeValue, 10);
      } else if (knownDataType && ['Float','Double'].includes(knownDataType)) {
        coerced = parseFloat(writeValue);
      } else if (writeValue === 'true') {
        coerced = true;
      } else if (writeValue === 'false') {
        coerced = false;
      } else if (!isNaN(Number(writeValue)) && writeValue.trim() !== '') {
        coerced = Number(writeValue);
      }

      const result = await window.electronAPI.opcua.write(sessionId, writeNodeId, coerced, knownDataType);
      setWriteStatus({ ok: result.success, msg: result.statusCode || 'OK' });
    } catch (err: any) {
      setWriteStatus({ ok: false, msg: err.message });
    } finally {
      setIsWriting(false);
    }
  };

  const copyNodeId = (nodeId: string) => {
    navigator.clipboard.writeText(nodeId);
    setCopiedNodeId(nodeId);
    setTimeout(() => setCopiedNodeId(null), 1500);
  };

  const renderTreeNode = (node: BrowseNode, path: number[], depth: number = 0) => {
    const isVariable = node.nodeClass === 2;
    const isObject = node.nodeClass === 1;
    const hasChildren = node.nodeClass === 1 || node.nodeClass === 8;

    return (
      <div key={node.nodeId}>
        <div
          className={`flex items-center gap-1 py-1 px-2 rounded cursor-pointer hover:bg-gray-700/50 ${
            selectedNode?.nodeId === node.nodeId ? 'bg-blue-900/30' : ''
          }`}
          style={{ paddingLeft: `${depth * 16 + 8}px` }}
          onClick={() => handleNodeSelect(node)}
        >
          {hasChildren && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                handleNodeExpand(node, path);
              }}
              className="p-0.5 hover:bg-gray-600 rounded"
            >
              {node.loading ? (
                <RefreshCw size={14} className="animate-spin text-gray-500" />
              ) : node.expanded ? (
                <ChevronDown size={14} className="text-gray-500" />
              ) : (
                <ChevronRight size={14} className="text-gray-500" />
              )}
            </button>
          )}
          {!hasChildren && <span className="w-5" />}

          {isObject ? (
            <Folder size={14} className="text-yellow-500" />
          ) : isVariable ? (
            <File size={14} className="text-blue-400" />
          ) : (
            <File size={14} className="text-gray-500" />
          )}

          <span className="text-sm truncate flex-1">{node.displayName}</span>

          {isVariable && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                handleAddToMonitor(node);
              }}
              className="p-1 hover:bg-gray-600 rounded opacity-0 group-hover:opacity-100"
              title="Monitor this variable"
            >
              <Eye size={12} className="text-gray-400" />
            </button>
          )}
        </div>

        {node.expanded && node.children && (
          <div>
            {node.children.map((child, idx) =>
              renderTreeNode(child, [...path, idx], depth + 1)
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="p-6 space-y-6">
      {/* Connection Panel */}
      <div className="card p-4">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-medium text-gray-300">OPC UA Connection</h3>
          <div className="flex items-center gap-2">
            <span
              className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-500' : 'bg-gray-500'}`}
            />
            <span className="text-xs text-gray-400">
              {isConnected ? 'Connected' : 'Disconnected'}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="lg:col-span-2">
            <label className="block text-xs text-gray-400 mb-1">Endpoint URL</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={config.endpointUrl}
                onChange={(e) => setConfig({ ...config, endpointUrl: e.target.value })}
                placeholder="opc.tcp://localhost:4840"
                className="flex-1"
                disabled={isConnected}
              />
              <button
                onClick={handleDiscover}
                disabled={isDiscovering || isConnected}
                className="btn btn-secondary flex items-center gap-1"
                title="Discover endpoints"
              >
                {isDiscovering ? (
                  <RefreshCw size={16} className="animate-spin" />
                ) : (
                  <Search size={16} />
                )}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs text-gray-400 mb-1">Security Mode</label>
            <select
              value={config.securityMode}
              onChange={(e) =>
                setConfig({ ...config, securityMode: e.target.value as any })
              }
              className="w-full"
              disabled={isConnected}
            >
              <option value="None">None</option>
              <option value="Sign">Sign</option>
              <option value="SignAndEncrypt">Sign & Encrypt</option>
            </select>
          </div>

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

        {/* Authentication (collapsible) */}
        <details className="mt-4">
          <summary className="text-xs text-gray-500 cursor-pointer hover:text-gray-300">
            Authentication (optional)
          </summary>
          <div className="grid grid-cols-2 gap-4 mt-2">
            <div>
              <label className="block text-xs text-gray-400 mb-1">Username</label>
              <input
                type="text"
                value={config.username}
                onChange={(e) => setConfig({ ...config, username: e.target.value })}
                className="w-full"
                disabled={isConnected}
              />
            </div>
            <div>
              <label className="block text-xs text-gray-400 mb-1">Password</label>
              <input
                type="password"
                value={config.password}
                onChange={(e) => setConfig({ ...config, password: e.target.value })}
                className="w-full"
                disabled={isConnected}
              />
            </div>
          </div>
        </details>

        {/* Discovered Endpoints */}
        {endpoints.length > 0 && (
          <div className="mt-4 p-3 bg-gray-800 rounded">
            <p className="text-xs text-gray-400 mb-2">Discovered Endpoints:</p>
            <div className="space-y-1">
              {endpoints.map((ep, idx) => (
                <button
                  key={idx}
                  onClick={() =>
                    setConfig({
                      ...config,
                      endpointUrl: ep.endpointUrl,
                      securityMode: ep.securityMode as any,
                    })
                  }
                  className="block w-full text-left text-xs p-2 rounded hover:bg-gray-700"
                >
                  <span className="text-blue-400">{ep.endpointUrl}</span>
                  <span className="text-gray-500 ml-2">
                    [{ep.securityMode}]
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {connectionError && (
          <div className="mt-3 p-2 bg-red-900/30 border border-red-800 rounded text-sm text-red-400">
            {connectionError}
          </div>
        )}
      </div>

      {/* Main Content */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Address Space Browser */}
        <div className="lg:col-span-2 card">
          <div className="p-4 border-b border-gray-700">
            <h3 className="text-sm font-medium text-gray-300">Address Space</h3>
          </div>
          <div className="p-2 overflow-auto max-h-[500px]">
            {!isConnected ? (
              <div className="p-8 text-center text-gray-500">
                Connect to a server to browse the address space
              </div>
            ) : browseTree.length === 0 ? (
              <div className="p-8 text-center text-gray-500">
                <RefreshCw size={24} className="animate-spin mx-auto mb-2" />
                Loading...
              </div>
            ) : (
              <div className="group">
                {browseTree.map((node, idx) => renderTreeNode(node, [idx]))}
              </div>
            )}
          </div>
        </div>

        {/* Right Panel - Monitor / Attributes */}
        <div className="card flex flex-col">
          <div className="tab-list">
            <button
              className={`tab ${activeTab === 'monitor' ? 'active' : ''}`}
              onClick={() => setActiveTab('monitor')}
            >
              Monitor ({monitoredItems.length})
            </button>
            <button
              className={`tab ${activeTab === 'attributes' ? 'active' : ''}`}
              onClick={() => setActiveTab('attributes')}
            >
              Attributes
            </button>
          </div>

          <div className="flex-1 overflow-auto">
            {activeTab === 'monitor' && (
              <div className="divide-y divide-gray-800">
                {monitoredItems.length === 0 ? (
                  <div className="p-4 text-center text-gray-500 text-sm">
                    Click the eye icon on variables to monitor them
                  </div>
                ) : (
                  monitoredItems.map((item) => (
                    <div key={item.nodeId} className="p-3">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-sm font-medium truncate">{item.displayName}</span>
                        <button
                          onClick={() => handleRemoveFromMonitor(item.nodeId)}
                          className="text-gray-500 hover:text-red-400"
                        >
                          <EyeOff size={14} />
                        </button>
                      </div>
                      <div className="text-xs font-mono text-gray-600 truncate mb-0.5">{item.nodeId}</div>
                      {writeNodeId === item.nodeId ? (
                        <div className="flex items-center gap-1 mt-1">
                          <input
                            type="text"
                            value={writeValue}
                            onChange={(e) => setWriteValue(e.target.value)}
                            onKeyDown={(e) => { if (e.key === 'Enter') handleWrite(); if (e.key === 'Escape') setWriteNodeId(null); }}
                            autoFocus
                            className="flex-1 text-sm font-mono"
                            placeholder="new value"
                          />
                          <button onClick={handleWrite} disabled={isWriting} className="p-1 hover:bg-gray-600 rounded" title="Write">
                            {isWriting ? <RefreshCw size={13} className="animate-spin text-blue-400" /> : <Check size={13} className="text-green-400" />}
                          </button>
                          <button onClick={() => { setWriteNodeId(null); setWriteStatus(null); }} className="p-1 hover:bg-gray-600 rounded">
                            <X size={13} className="text-gray-400" />
                          </button>
                        </div>
                      ) : (
                        <div
                          className="text-lg font-mono text-blue-400 cursor-pointer hover:text-blue-300"
                          title="Click to write"
                          onClick={() => { setWriteNodeId(item.nodeId); setWriteValue(item.value !== undefined ? String(item.value) : ''); setWriteStatus(null); }}
                        >
                          {item.value !== undefined ? String(item.value) : '—'}
                          <Edit3 size={11} className="inline ml-1 opacity-40" />
                        </div>
                      )}
                      {writeNodeId === item.nodeId && writeStatus && (
                        <div className={`text-xs mt-1 ${writeStatus.ok ? 'text-green-400' : 'text-red-400'}`}>
                          {writeStatus.ok ? '✓' : '✗'} {writeStatus.msg}
                        </div>
                      )}
                      <div className="flex items-center justify-between text-xs text-gray-500 mt-1">
                        <span>{item.dataType || 'Unknown'}</span>
                        <span>{item.timestamp?.toLocaleTimeString()}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {activeTab === 'attributes' && (
              <div className="p-4">
                {selectedNode ? (
                  <div className="space-y-3">
                    <div>
                      <label className="text-xs text-gray-500">Display Name</label>
                      <div className="text-sm font-medium">{selectedNode.displayName}</div>
                    </div>

                    {/* Node ID — prominent with copy button */}
                    <div className="p-2 bg-gray-900 rounded border border-gray-700">
                      <label className="text-xs text-gray-500 block mb-1">Node ID (full path)</label>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-mono text-blue-400 break-all flex-1">
                          {selectedNode.nodeId}
                        </span>
                        <button
                          onClick={() => copyNodeId(selectedNode.nodeId)}
                          className="p-1 hover:bg-gray-700 rounded shrink-0"
                          title="Copy node ID"
                        >
                          {copiedNodeId === selectedNode.nodeId
                            ? <Check size={13} className="text-green-400" />
                            : <Copy size={13} className="text-gray-400" />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="text-xs text-gray-500">Browse Name</label>
                      <div className="text-sm">{selectedNode.browseName}</div>
                    </div>
                    <div>
                      <label className="text-xs text-gray-500">Node Class</label>
                      <div className="text-sm">
                        {NODE_CLASS_NAMES[selectedNode.nodeClass] || selectedNode.nodeClass}
                      </div>
                    </div>
                    {selectedNode.typeDefinition && (
                      <div>
                        <label className="text-xs text-gray-500">Type Definition</label>
                        <div className="text-sm">{selectedNode.typeDefinition}</div>
                      </div>
                    )}
                    {(selectedNode as any).value !== undefined && (
                      <div>
                        <label className="text-xs text-gray-500">Current Value</label>
                        <div className="text-sm font-mono text-green-400">
                          {String((selectedNode as any).value)}
                        </div>
                      </div>
                    )}

                    {/* Write control — only for Variable nodes */}
                    {selectedNode.nodeClass === 2 && isConnected && (
                      <div className="pt-2 border-t border-gray-700">
                        <label className="text-xs text-gray-500 block mb-1">Write Value</label>
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={writeNodeId === selectedNode.nodeId ? writeValue : ''}
                            onChange={(e) => { setWriteNodeId(selectedNode.nodeId); setWriteValue(e.target.value); }}
                            onFocus={() => { setWriteNodeId(selectedNode.nodeId); setWriteStatus(null); }}
                            onKeyDown={(e) => { if (e.key === 'Enter') handleWrite(); }}
                            placeholder="new value…"
                            className="flex-1 text-sm font-mono"
                          />
                          <button
                            onClick={handleWrite}
                            disabled={isWriting || writeNodeId !== selectedNode.nodeId}
                            className="btn btn-primary py-1 px-2 flex items-center gap-1 text-xs"
                          >
                            {isWriting ? <RefreshCw size={13} className="animate-spin" /> : <Play size={13} />}
                            Write
                          </button>
                        </div>
                        {writeNodeId === selectedNode.nodeId && writeStatus && (
                          <div className={`text-xs mt-1 ${writeStatus.ok ? 'text-green-400' : 'text-red-400'}`}>
                            {writeStatus.ok ? '✓' : '✗'} {writeStatus.msg}
                          </div>
                        )}
                        <p className="text-xs text-gray-600 mt-1">
                          true/false for booleans, numbers auto-detected
                        </p>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-center text-gray-500 text-sm">
                    Select a node to view attributes
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default OpcuaClientPage;
