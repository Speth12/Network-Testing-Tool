import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { useConnectionStore } from '../stores/connectionStore';
import {
  Link, Unlink, Plus, Trash2, Send, RefreshCw,
  ChevronRight, ChevronDown, Eye, EyeOff, Copy,
  Zap, AlertCircle, CheckCircle,
} from 'lucide-react';

// ─── Types ───────────────────────────────────────────────────────────────────

interface MqttMessage {
  id: string;
  topic: string;
  payload: string;
  payloadBytes: number;
  isJson: boolean;
  parsedJson?: any;
  isSparkplug?: boolean;
  msgType?: string;
  groupId?: string;
  nodeId?: string;
  deviceId?: string;
  qos: number;
  retain: boolean;
  timestamp: string;
}

interface TopicNode {
  name: string;
  path: string;
  children: Map<string, TopicNode>;
  messageCount: number;
  lastMessage?: MqttMessage;
  expanded?: boolean;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function buildTopicTree(messages: MqttMessage[]): TopicNode {
  const root: TopicNode = { name: '', path: '', children: new Map(), messageCount: 0 };
  for (const msg of messages) {
    const parts = msg.topic.split('/');
    let node = root;
    let path = '';
    for (const part of parts) {
      path = path ? `${path}/${part}` : part;
      if (!node.children.has(part)) {
        node.children.set(part, { name: part, path, children: new Map(), messageCount: 0 });
      }
      node = node.children.get(part)!;
      node.messageCount++;
      node.lastMessage = msg;
    }
  }
  return root;
}

function formatPayload(msg: MqttMessage): string {
  if (msg.isJson && msg.parsedJson !== undefined) {
    return JSON.stringify(msg.parsedJson, null, 2);
  }
  return msg.payload;
}

// ─── Tree Node Component ──────────────────────────────────────────────────────

function TreeNodeRow({
  node,
  depth,
  onSelect,
  selected,
}: {
  node: TopicNode;
  depth: number;
  onSelect: (node: TopicNode) => void;
  selected: string | null;
}) {
  const [expanded, setExpanded] = useState(true);
  const hasChildren = node.children.size > 0;

  return (
    <div>
      <div
        className={`flex items-center gap-1 py-1 px-2 cursor-pointer hover:bg-gray-700/50 rounded ${
          selected === node.path ? 'bg-blue-900/30' : ''
        }`}
        style={{ paddingLeft: `${depth * 14 + 8}px` }}
        onClick={() => onSelect(node)}
      >
        {hasChildren ? (
          <button
            className="p-0.5 hover:bg-gray-600 rounded"
            onClick={(e) => { e.stopPropagation(); setExpanded(!expanded); }}
          >
            {expanded ? <ChevronDown size={12} className="text-gray-400" /> : <ChevronRight size={12} className="text-gray-400" />}
          </button>
        ) : (
          <span className="w-4" />
        )}
        <span className="text-sm flex-1 truncate">{node.name}</span>
        <span className="text-xs text-gray-500 shrink-0 ml-1">{node.messageCount}</span>
        {node.lastMessage?.isSparkplug && (
          <span className="text-xs bg-purple-800/50 text-purple-300 px-1 rounded ml-1">SpBv1</span>
        )}
        {node.lastMessage?.retain && (
          <span className="text-xs bg-yellow-800/50 text-yellow-300 px-1 rounded ml-1">R</span>
        )}
      </div>
      {expanded && hasChildren && (
        <div>
          {Array.from(node.children.values()).map((child) => (
            <TreeNodeRow key={child.path} node={child} depth={depth + 1} onSelect={onSelect} selected={selected} />
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

function MqttClientPage() {
  const storeMqtt = useConnectionStore((s) => s.mqtt);
  const setStoreMqtt = useConnectionStore((s) => s.setMqtt);
  const location = useLocation();
  const prefill = (location.state as any)?.host ?? '';

  // Connection config
  const [host, setHost] = useState(prefill || storeMqtt.host || 'localhost');
  const [port, setPort] = useState(storeMqtt.port || 1883);
  const [clientId, setClientId] = useState(storeMqtt.clientId || `ToolSuite_${Math.random().toString(16).slice(2, 8)}`);
  const [username, setUsername] = useState(storeMqtt.username || '');
  const [password, setPassword] = useState(storeMqtt.password || '');

  useEffect(() => {
    setStoreMqtt({ host, port, clientId, username, password });
  }, [host, port, clientId, username, password]);
  const [ssl, setSsl] = useState(false);
  const [rejectUnauthorized, setRejectUnauthorized] = useState(true);
  const [mqttVersion, setMqttVersion] = useState<3 | 4 | 5>(4);

  // Connection state
  const [connectionId, setConnectionId] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [connError, setConnError] = useState<string | null>(null);
  const isConnected = connectionId !== null;

  // Subscriptions
  const [subscriptions, setSubscriptions] = useState<{ topic: string; qos: number }[]>([]);
  const [newTopic, setNewTopic] = useState('#');
  const [newQos, setNewQos] = useState<0 | 1 | 2>(0);

  // Messages
  const [messages, setMessages] = useState<MqttMessage[]>([]);
  const [filterTopic, setFilterTopic] = useState('');
  const [selectedTopicPath, setSelectedTopicPath] = useState<string | null>(null);
  const [showRetained, setShowRetained] = useState(true);
  const [maxMessages] = useState(500);
  const msgIdRef = useRef(0);

  // Publish
  const [pubTopic, setPubTopic] = useState('test/topic');
  const [pubPayload, setPubPayload] = useState('{"value": 123}');
  const [pubQos, setPubQos] = useState<0 | 1 | 2>(0);
  const [pubRetain, setPubRetain] = useState(false);
  const [pubFormat, setPubFormat] = useState<'text' | 'json' | 'hex'>('text');
  const [publishing, setPublishing] = useState(false);

  // UI
  const [activeTab, setActiveTab] = useState<'tree' | 'stream'>('tree');
  const [selectedMsg, setSelectedMsg] = useState<MqttMessage | null>(null);

  // Listen for incoming MQTT messages
  useEffect(() => {
    window.electronAPI.on('mqtt:message', (data: any) => {
      const msg: MqttMessage = { ...data, id: String(++msgIdRef.current) };
      setMessages((prev) => {
        const next = [msg, ...prev];
        return next.length > maxMessages ? next.slice(0, maxMessages) : next;
      });
    });
    window.electronAPI.on('mqtt:disconnected', (data: any) => {
      if (data.connectionId === connectionId) {
        setConnectionId(null);
        setConnError('Broker disconnected');
      }
    });
    window.electronAPI.on('mqtt:error', (data: any) => {
      setConnError(data.error);
    });
    return () => {
      window.electronAPI.off('mqtt:message');
      window.electronAPI.off('mqtt:disconnected');
      window.electronAPI.off('mqtt:error');
    };
  }, [connectionId, maxMessages]);

  const handleConnect = async () => {
    setConnecting(true);
    setConnError(null);
    try {
      const result = await window.electronAPI.mqtt.connect({
        host, port, clientId, username: username || undefined,
        password: password || undefined, useTls: ssl, version: mqttVersion,
      });
      setConnectionId(result.connectionId);
    } catch (e: any) {
      setConnError(e.message);
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    if (!connectionId) return;
    await window.electronAPI.mqtt.disconnect(connectionId).catch(() => {});
    setConnectionId(null);
    setSubscriptions([]);
    setMessages([]);
  };

  const handleSubscribe = async () => {
    if (!connectionId || !newTopic.trim()) return;
    try {
      await window.electronAPI.mqtt.subscribe(connectionId, newTopic.trim(), newQos);
      setSubscriptions((prev) => {
        if (prev.find((s) => s.topic === newTopic.trim())) return prev;
        return [...prev, { topic: newTopic.trim(), qos: newQos }];
      });
    } catch (e: any) {
      setConnError(e.message);
    }
  };

  const handleUnsubscribe = async (topic: string) => {
    if (!connectionId) return;
    await window.electronAPI.mqtt.unsubscribe(connectionId, topic).catch(() => {});
    setSubscriptions((prev) => prev.filter((s) => s.topic !== topic));
  };

  const handlePublish = async () => {
    if (!connectionId || !pubTopic.trim()) return;
    setPublishing(true);
    try {
      await window.electronAPI.mqtt.publish(connectionId, pubTopic.trim(), pubPayload, {
        qos: pubQos, retain: pubRetain, format: pubFormat,
      });
    } catch (e: any) {
      setConnError(e.message);
    } finally {
      setPublishing(false);
    }
  };

  const clearMessages = useCallback(() => {
    setMessages([]);
    setSelectedMsg(null);
    setSelectedTopicPath(null);
  }, []);

  // Build topic tree from messages
  const topicTree = buildTopicTree(messages);

  // Filtered message stream
  const filteredMessages = messages.filter((m) => {
    if (!showRetained && m.retain) return false;
    if (selectedTopicPath) {
      if (!m.topic.startsWith(selectedTopicPath) &&
          m.topic !== selectedTopicPath &&
          !(m.topic.startsWith(selectedTopicPath + '/'))) return false;
    }
    if (filterTopic && !m.topic.toLowerCase().includes(filterTopic.toLowerCase())) return false;
    return true;
  });

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* ── Connection Bar ─────────────────────────────────────────────── */}
      <div className="p-4 border-b border-gray-800 bg-gray-900/50 space-y-3 flex-shrink-0">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex-1 grid grid-cols-2 md:grid-cols-5 gap-2 min-w-0">
            <div className="md:col-span-2">
              <label className="block text-xs text-gray-400 mb-1">Broker Host</label>
              <input value={host} onChange={(e) => setHost(e.target.value)} placeholder="10.0.0.220" className="w-full" disabled={isConnected} />
            </div>
            <div>
              <label className="block text-xs text-gray-400 mb-1">Port</label>
              <input type="number" value={port} onChange={(e) => setPort(Number(e.target.value))} className="w-full" disabled={isConnected} />
            </div>
            <div>
              <label className="block text-xs text-gray-400 mb-1">MQTT Version</label>
              <select value={mqttVersion} onChange={(e) => setMqttVersion(Number(e.target.value) as any)} className="w-full" disabled={isConnected}>
                <option value={3}>3.1</option>
                <option value={4}>3.1.1</option>
                <option value={5}>5.0</option>
              </select>
            </div>
            <div className="flex items-end gap-2">
              <label className="flex items-center gap-1 text-xs text-gray-400 mb-2 cursor-pointer">
                <input type="checkbox" checked={ssl} onChange={(e) => setSsl(e.target.checked)} disabled={isConnected} />
                TLS/SSL
              </label>
              {!isConnected ? (
                <button onClick={handleConnect} disabled={connecting} className="btn btn-primary flex items-center gap-1">
                  {connecting ? <RefreshCw size={14} className="animate-spin" /> : <Link size={14} />}
                  {connecting ? 'Connecting' : 'Connect'}
                </button>
              ) : (
                <button onClick={handleDisconnect} className="btn btn-danger flex items-center gap-1">
                  <Unlink size={14} /> Disconnect
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Auth + advanced (collapsed) */}
        <details>
          <summary className="text-xs text-gray-500 cursor-pointer hover:text-gray-300">Authentication &amp; Advanced</summary>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mt-2">
            <div>
              <label className="block text-xs text-gray-400 mb-1">Username</label>
              <input value={username} onChange={(e) => setUsername(e.target.value)} className="w-full" disabled={isConnected} />
            </div>
            <div>
              <label className="block text-xs text-gray-400 mb-1">Password</label>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full" disabled={isConnected} />
            </div>
            <div>
              <label className="block text-xs text-gray-400 mb-1">Client ID</label>
              <input value={clientId} onChange={(e) => setClientId(e.target.value)} className="w-full" disabled={isConnected} />
            </div>
            {ssl && (
              <div className="flex items-end pb-1">
                <label className="flex items-center gap-1 text-xs text-gray-400 cursor-pointer">
                  <input type="checkbox" checked={rejectUnauthorized} onChange={(e) => setRejectUnauthorized(e.target.checked)} disabled={isConnected} />
                  Verify Server Certificate
                </label>
              </div>
            )}
          </div>
        </details>

        {connError && (
          <div className="flex items-center gap-2 text-sm text-red-400 bg-red-900/20 border border-red-800 rounded px-3 py-2">
            <AlertCircle size={14} /> {connError}
          </div>
        )}
      </div>

      {/* ── Body ──────────────────────────────────────────────────────────── */}
      <div className="flex flex-1 overflow-hidden min-h-0">

        {/* Left: Subscribe + Tree/Stream ─────────────────────────────────── */}
        <div className="flex flex-col w-80 border-r border-gray-800 flex-shrink-0 overflow-hidden">
          {/* Subscribe input */}
          <div className="p-3 border-b border-gray-800 space-y-2">
            <p className="text-xs text-gray-400 uppercase tracking-wider">Subscriptions</p>
            <input value={newTopic} onChange={(e) => setNewTopic(e.target.value)} placeholder="#" className="w-full text-sm" onKeyDown={(e) => e.key === 'Enter' && handleSubscribe()} disabled={!isConnected} />
            <div className="flex gap-1">
              <select value={newQos} onChange={(e) => setNewQos(Number(e.target.value) as any)} className="flex-1 text-sm" disabled={!isConnected}>
                <option value={0}>QoS 0</option>
                <option value={1}>QoS 1</option>
                <option value={2}>QoS 2</option>
              </select>
              <button onClick={handleSubscribe} disabled={!isConnected} className="btn btn-primary px-3 py-1.5 text-xs flex items-center gap-1" title="Subscribe">
                <Plus size={13} /> Subscribe
              </button>
            </div>
            <div className="space-y-1 max-h-24 overflow-y-auto">
              {subscriptions.map((s) => (
                <div key={s.topic} className="flex items-center justify-between text-xs bg-gray-800 rounded px-2 py-1">
                  <span className="font-mono truncate text-green-400">{s.topic}</span>
                  <div className="flex items-center gap-1 ml-1">
                    <span className="text-gray-500">Q{s.qos}</span>
                    <button onClick={() => handleUnsubscribe(s.topic)} className="text-gray-500 hover:text-red-400"><Trash2 size={11} /></button>
                  </div>
                </div>
              ))}
              {subscriptions.length === 0 && <p className="text-xs text-gray-600 text-center py-1">No subscriptions</p>}
            </div>
          </div>

          {/* Tab: Tree / Stream */}
          <div className="tab-list border-b border-gray-800">
            <button className={`tab ${activeTab === 'tree' ? 'active' : ''}`} onClick={() => setActiveTab('tree')}>Topic Tree</button>
            <button className={`tab ${activeTab === 'stream' ? 'active' : ''}`} onClick={() => setActiveTab('stream')}>Stream ({messages.length})</button>
          </div>

          {/* Controls row */}
          <div className="flex items-center gap-1 p-2 border-b border-gray-800">
            <input value={filterTopic} onChange={(e) => setFilterTopic(e.target.value)} placeholder="Filter topics..." className="flex-1 text-xs py-1" />
            <button onClick={clearMessages} className="btn btn-secondary p-1.5" title="Clear messages"><Trash2 size={12} /></button>
            <button onClick={() => setShowRetained(!showRetained)} className={`btn p-1.5 ${showRetained ? 'btn-secondary' : 'bg-yellow-900/40 text-yellow-400 border border-yellow-800'}`} title={showRetained ? 'Hiding retained' : 'Showing retained'}>
              {showRetained ? <Eye size={12} /> : <EyeOff size={12} />}
            </button>
          </div>

          {/* Tree / stream content */}
          <div className="flex-1 overflow-y-auto text-sm">
            {activeTab === 'tree' ? (
              <div className="p-1">
                {topicTree.children.size === 0 ? (
                  <p className="text-center text-gray-600 text-xs py-8">
                    {isConnected ? 'Waiting for messages...' : 'Connect to see topics'}
                  </p>
                ) : (
                  Array.from(topicTree.children.values()).map((node) => (
                    <TreeNodeRow
                      key={node.path}
                      node={node}
                      depth={0}
                      selected={selectedTopicPath}
                      onSelect={(n) => {
                        setSelectedTopicPath(n.path === selectedTopicPath ? null : n.path);
                        setSelectedMsg(n.lastMessage ?? null);
                      }}
                    />
                  ))
                )}
              </div>
            ) : (
              <div>
                {filteredMessages.length === 0 ? (
                  <p className="text-center text-gray-600 text-xs py-8">No messages</p>
                ) : (
                  filteredMessages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`border-b border-gray-800/50 px-2 py-1.5 cursor-pointer hover:bg-gray-800/50 ${selectedMsg?.id === msg.id ? 'bg-blue-900/20' : ''}`}
                      onClick={() => setSelectedMsg(msg)}
                    >
                      <div className="flex items-center gap-1 min-w-0">
                        <span className="font-mono text-xs text-blue-400 truncate flex-1">{msg.topic}</span>
                        {msg.isSparkplug && <span className="text-purple-400 text-xs">⚡</span>}
                        {msg.retain && <span className="text-yellow-500 text-xs" title="Retained">R</span>}
                      </div>
                      <div className="text-xs text-gray-500 truncate">{msg.payload.slice(0, 60)}</div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right: Message detail + Publish ─────────────────────────────── */}
        <div className="flex flex-col flex-1 overflow-hidden min-w-0">

          {/* Message detail */}
          <div className="flex-1 overflow-auto p-4 min-h-0">
            {selectedMsg ? (
              <div className="space-y-4">
                {/* Header */}
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-blue-400 text-sm">{selectedMsg.topic}</span>
                      {selectedMsg.retain && <span className="text-xs bg-yellow-800/40 text-yellow-300 px-1.5 py-0.5 rounded">RETAINED</span>}
                      {selectedMsg.isSparkplug && (
                        <span className="text-xs bg-purple-800/40 text-purple-300 px-1.5 py-0.5 rounded flex items-center gap-1">
                          <Zap size={10} /> Sparkplug B
                        </span>
                      )}
                      <span className={`text-xs px-1.5 py-0.5 rounded ${
                        selectedMsg.qos === 0 ? 'bg-gray-700 text-gray-300' :
                        selectedMsg.qos === 1 ? 'bg-blue-900/50 text-blue-300' :
                        'bg-green-900/50 text-green-300'
                      }`}>QoS {selectedMsg.qos}</span>
                    </div>
                    <div className="text-xs text-gray-500 mt-1">{new Date(selectedMsg.timestamp).toLocaleString()} · {selectedMsg.payloadBytes} bytes</div>
                  </div>
                  <div className="flex gap-1">
                    <button
                      onClick={() => navigator.clipboard.writeText(selectedMsg.topic)}
                      className="btn btn-secondary p-1.5" title="Copy topic"
                    ><Copy size={12} /></button>
                    <button
                      onClick={() => { setPubTopic(selectedMsg.topic); setPubPayload(formatPayload(selectedMsg)); }}
                      className="btn btn-secondary p-1.5 text-xs"
                      title="Copy to publisher"
                    ><Send size={12} /></button>
                  </div>
                </div>

                {/* Sparkplug B details */}
                {selectedMsg.isSparkplug && (
                  <div className="bg-purple-900/20 border border-purple-800/50 rounded p-3 text-xs space-y-1">
                    <p className="text-purple-300 font-medium">Sparkplug B Metadata</p>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-gray-300">
                      {selectedMsg.groupId && <><span className="text-gray-500">Group ID</span><span>{selectedMsg.groupId}</span></>}
                      {selectedMsg.msgType && <><span className="text-gray-500">Message Type</span><span>{selectedMsg.msgType}</span></>}
                      {selectedMsg.nodeId && <><span className="text-gray-500">Node ID</span><span>{selectedMsg.nodeId}</span></>}
                      {selectedMsg.deviceId && <><span className="text-gray-500">Device ID</span><span>{selectedMsg.deviceId}</span></>}
                    </div>
                    <p className="text-gray-500 mt-1">Payload shown as hex (Protobuf encoded). Use a Sparkplug B decoder to parse metrics.</p>
                  </div>
                )}

                {/* Payload */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-xs text-gray-400">Payload</label>
                    <button onClick={() => navigator.clipboard.writeText(formatPayload(selectedMsg))} className="text-xs text-gray-500 hover:text-gray-300 flex items-center gap-1">
                      <Copy size={11} /> Copy
                    </button>
                  </div>
                  <pre className="bg-gray-800 rounded p-3 text-xs font-mono text-green-300 overflow-auto max-h-64 whitespace-pre-wrap break-all">
                    {formatPayload(selectedMsg)}
                  </pre>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center h-full text-gray-600">
                <Eye size={32} className="mb-2" />
                <p className="text-sm">Select a topic or message to inspect</p>
              </div>
            )}
          </div>

          {/* Publish panel */}
          <div className="border-t border-gray-800 p-4 space-y-3 flex-shrink-0">
            <div className="flex items-center justify-between">
              <h3 className="text-xs text-gray-400 uppercase tracking-wider">Publish</h3>
              <div className="flex gap-2 items-center">
                <select value={pubFormat} onChange={(e) => setPubFormat(e.target.value as any)} className="text-xs py-1">
                  <option value="text">Text</option>
                  <option value="json">JSON</option>
                  <option value="hex">Hex</option>
                </select>
                <select value={pubQos} onChange={(e) => setPubQos(Number(e.target.value) as any)} className="text-xs py-1">
                  <option value={0}>QoS 0</option>
                  <option value={1}>QoS 1</option>
                  <option value={2}>QoS 2</option>
                </select>
                <label className="flex items-center gap-1 text-xs text-gray-400 cursor-pointer">
                  <input type="checkbox" checked={pubRetain} onChange={(e) => setPubRetain(e.target.checked)} />
                  Retain
                </label>
              </div>
            </div>

            <div className="flex gap-2">
              <input value={pubTopic} onChange={(e) => setPubTopic(e.target.value)} placeholder="Topic" className="w-64 text-sm" />
              <button onClick={handlePublish} disabled={!isConnected || publishing} className="btn btn-primary flex items-center gap-1 shrink-0">
                {publishing ? <RefreshCw size={14} className="animate-spin" /> : <Send size={14} />}
                Publish
              </button>
            </div>

            <textarea
              value={pubPayload}
              onChange={(e) => setPubPayload(e.target.value)}
              placeholder='{"key": "value"}'
              className="w-full font-mono text-xs resize-none h-20"
              disabled={!isConnected}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export default MqttClientPage;
