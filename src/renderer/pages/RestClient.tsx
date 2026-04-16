import React, { useState } from 'react';
import {
  Send,
  Plus,
  Trash2,
  Save,
  FolderOpen,
  Copy,
  ChevronDown,
  ChevronRight,
  Clock,
  Check,
  X,
} from 'lucide-react';

type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
type AuthType = 'none' | 'basic' | 'bearer' | 'apikey';
type BodyType = 'none' | 'json' | 'form' | 'raw';

interface KeyValuePair {
  id: string;
  key: string;
  value: string;
  enabled: boolean;
}

interface RequestConfig {
  id: string;
  name: string;
  method: HttpMethod;
  url: string;
  headers: KeyValuePair[];
  params: KeyValuePair[];
  authType: AuthType;
  authConfig: {
    username?: string;
    password?: string;
    token?: string;
    apiKeyName?: string;
    apiKeyValue?: string;
    apiKeyLocation?: 'header' | 'query';
  };
  bodyType: BodyType;
  body: string;
}

interface ResponseData {
  status: number;
  statusText: string;
  headers: Record<string, string>;
  body: string;
  time: number;
  size: number;
}

interface Collection {
  id: string;
  name: string;
  requests: RequestConfig[];
  expanded: boolean;
}

const METHOD_COLORS: Record<HttpMethod, string> = {
  GET: 'text-green-400',
  POST: 'text-yellow-400',
  PUT: 'text-blue-400',
  PATCH: 'text-purple-400',
  DELETE: 'text-red-400',
};

const DEFAULT_REQUEST: RequestConfig = {
  id: '',
  name: 'New Request',
  method: 'GET',
  url: '',
  headers: [],
  params: [],
  authType: 'none',
  authConfig: {},
  bodyType: 'none',
  body: '',
};

function RestClientPage() {
  // Collections
  const [collections, setCollections] = useState<Collection[]>([
    {
      id: '1',
      name: 'My Collection',
      requests: [],
      expanded: true,
    },
  ]);

  // Current request
  const [request, setRequest] = useState<RequestConfig>({
    ...DEFAULT_REQUEST,
    id: Date.now().toString(),
  });

  // Response
  const [response, setResponse] = useState<ResponseData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // UI state
  const [activeTab, setActiveTab] = useState<'params' | 'headers' | 'auth' | 'body'>('params');
  const [responseTab, setResponseTab] = useState<'body' | 'headers'>('body');

  const addKeyValuePair = (type: 'headers' | 'params') => {
    const newPair: KeyValuePair = {
      id: Date.now().toString(),
      key: '',
      value: '',
      enabled: true,
    };
    setRequest((prev) => ({
      ...prev,
      [type]: [...prev[type], newPair],
    }));
  };

  const updateKeyValuePair = (
    type: 'headers' | 'params',
    id: string,
    field: keyof KeyValuePair,
    value: string | boolean
  ) => {
    setRequest((prev) => ({
      ...prev,
      [type]: prev[type].map((pair) =>
        pair.id === id ? { ...pair, [field]: value } : pair
      ),
    }));
  };

  const removeKeyValuePair = (type: 'headers' | 'params', id: string) => {
    setRequest((prev) => ({
      ...prev,
      [type]: prev[type].filter((pair) => pair.id !== id),
    }));
  };

  const handleSend = async () => {
    setIsLoading(true);
    setError(null);
    setResponse(null);

    try {
      // Build headers
      const headers: Record<string, string> = {};
      request.headers.forEach((h) => {
        if (h.enabled && h.key) {
          headers[h.key] = h.value;
        }
      });

      // Build URL with params
      let url = request.url;
      const enabledParams = request.params.filter((p) => p.enabled && p.key);
      if (enabledParams.length > 0) {
        const searchParams = new URLSearchParams();
        enabledParams.forEach((p) => searchParams.append(p.key, p.value));
        url += (url.includes('?') ? '&' : '?') + searchParams.toString();
      }

      // Build auth
      const auth: any = { type: request.authType };
      switch (request.authType) {
        case 'basic':
          auth.username = request.authConfig.username;
          auth.password = request.authConfig.password;
          break;
        case 'bearer':
          auth.token = request.authConfig.token;
          break;
        case 'apikey':
          auth.key = request.authConfig.apiKeyName;
          auth.value = request.authConfig.apiKeyValue;
          auth.addTo = request.authConfig.apiKeyLocation || 'header';
          break;
      }

      // Build body
      let body: any = undefined;
      if (request.bodyType === 'json' && request.body) {
        try {
          body = JSON.parse(request.body);
          headers['Content-Type'] = 'application/json';
        } catch {
          throw new Error('Invalid JSON body');
        }
      } else if (request.bodyType === 'raw' && request.body) {
        body = request.body;
      }

      const startTime = Date.now();
      const result = await window.electronAPI.rest.send({
        method: request.method,
        url,
        headers,
        body,
        auth,
        timeout: 30000,
      });

      const endTime = Date.now();

      setResponse({
        status: result.status,
        statusText: result.statusText,
        headers: result.headers,
        body: typeof result.data === 'string' ? result.data : JSON.stringify(result.data, null, 2),
        time: endTime - startTime,
        size: new Blob([JSON.stringify(result.data)]).size,
      });
    } catch (err: any) {
      setError(err.message || 'Request failed');
    } finally {
      setIsLoading(false);
    }
  };

  const saveToCollection = (collectionId: string) => {
    setCollections((prev) =>
      prev.map((col) =>
        col.id === collectionId
          ? {
              ...col,
              requests: [...col.requests, { ...request, id: Date.now().toString() }],
            }
          : col
      )
    );
  };

  const loadRequest = (req: RequestConfig) => {
    setRequest(req);
    setResponse(null);
    setError(null);
  };

  const formatBytes = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
  };

  return (
    <div className="flex h-full">
      {/* Sidebar - Collections */}
      <div className="w-64 border-r border-gray-800 flex flex-col">
        <div className="p-3 border-b border-gray-800 flex items-center justify-between">
          <span className="text-sm font-medium text-gray-300">Collections</span>
          <button
            onClick={() =>
              setCollections((prev) => [
                ...prev,
                { id: Date.now().toString(), name: 'New Collection', requests: [], expanded: true },
              ])
            }
            className="p-1 hover:bg-gray-700 rounded"
            title="New collection"
          >
            <Plus size={16} className="text-gray-400" />
          </button>
        </div>

        <div className="flex-1 overflow-auto p-2">
          {collections.map((collection) => (
            <div key={collection.id} className="mb-2">
              <button
                onClick={() =>
                  setCollections((prev) =>
                    prev.map((c) =>
                      c.id === collection.id ? { ...c, expanded: !c.expanded } : c
                    )
                  )
                }
                className="flex items-center gap-1 w-full p-2 rounded hover:bg-gray-800 text-left"
              >
                {collection.expanded ? (
                  <ChevronDown size={14} className="text-gray-500" />
                ) : (
                  <ChevronRight size={14} className="text-gray-500" />
                )}
                <FolderOpen size={14} className="text-yellow-500" />
                <span className="text-sm truncate flex-1">{collection.name}</span>
              </button>

              {collection.expanded && (
                <div className="ml-4 space-y-1">
                  {collection.requests.map((req) => (
                    <button
                      key={req.id}
                      onClick={() => loadRequest(req)}
                      className="flex items-center gap-2 w-full p-2 rounded hover:bg-gray-800 text-left"
                    >
                      <span className={`text-xs font-mono ${METHOD_COLORS[req.method]}`}>
                        {req.method}
                      </span>
                      <span className="text-sm text-gray-400 truncate">{req.name}</span>
                    </button>
                  ))}

                  <button
                    onClick={() => saveToCollection(collection.id)}
                    className="flex items-center gap-2 w-full p-2 rounded hover:bg-gray-800 text-gray-500 text-xs"
                  >
                    <Plus size={12} />
                    Save current request
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* URL Bar */}
        <div className="p-4 border-b border-gray-800">
          <div className="flex gap-2">
            <select
              value={request.method}
              onChange={(e) => setRequest((prev) => ({ ...prev, method: e.target.value as HttpMethod }))}
              className={`w-28 font-mono font-medium ${METHOD_COLORS[request.method]}`}
            >
              {(['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as HttpMethod[]).map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>

            <input
              type="text"
              value={request.url}
              onChange={(e) => setRequest((prev) => ({ ...prev, url: e.target.value }))}
              placeholder="Enter request URL"
              className="flex-1 font-mono"
            />

            <button
              onClick={handleSend}
              disabled={isLoading || !request.url}
              className="btn btn-primary flex items-center gap-2 px-6"
            >
              {isLoading ? (
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <Send size={16} />
              )}
              Send
            </button>
          </div>
        </div>

        {/* Request/Response Split */}
        <div className="flex-1 flex overflow-hidden">
          {/* Request Panel */}
          <div className="w-1/2 border-r border-gray-800 flex flex-col">
            <div className="tab-list">
              <button
                className={`tab ${activeTab === 'params' ? 'active' : ''}`}
                onClick={() => setActiveTab('params')}
              >
                Params
                {request.params.filter((p) => p.enabled).length > 0 && (
                  <span className="ml-1 text-xs text-gray-500">
                    ({request.params.filter((p) => p.enabled).length})
                  </span>
                )}
              </button>
              <button
                className={`tab ${activeTab === 'headers' ? 'active' : ''}`}
                onClick={() => setActiveTab('headers')}
              >
                Headers
                {request.headers.filter((h) => h.enabled).length > 0 && (
                  <span className="ml-1 text-xs text-gray-500">
                    ({request.headers.filter((h) => h.enabled).length})
                  </span>
                )}
              </button>
              <button
                className={`tab ${activeTab === 'auth' ? 'active' : ''}`}
                onClick={() => setActiveTab('auth')}
              >
                Auth
              </button>
              <button
                className={`tab ${activeTab === 'body' ? 'active' : ''}`}
                onClick={() => setActiveTab('body')}
              >
                Body
              </button>
            </div>

            <div className="flex-1 overflow-auto p-4">
              {/* Params Tab */}
              {activeTab === 'params' && (
                <div className="space-y-2">
                  {request.params.map((param) => (
                    <div key={param.id} className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={param.enabled}
                        onChange={(e) =>
                          updateKeyValuePair('params', param.id, 'enabled', e.target.checked)
                        }
                        className="rounded"
                      />
                      <input
                        type="text"
                        value={param.key}
                        onChange={(e) =>
                          updateKeyValuePair('params', param.id, 'key', e.target.value)
                        }
                        placeholder="Key"
                        className="flex-1"
                      />
                      <input
                        type="text"
                        value={param.value}
                        onChange={(e) =>
                          updateKeyValuePair('params', param.id, 'value', e.target.value)
                        }
                        placeholder="Value"
                        className="flex-1"
                      />
                      <button
                        onClick={() => removeKeyValuePair('params', param.id)}
                        className="p-2 text-gray-500 hover:text-red-400"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                  <button
                    onClick={() => addKeyValuePair('params')}
                    className="text-sm text-gray-500 hover:text-gray-300 flex items-center gap-1"
                  >
                    <Plus size={14} />
                    Add parameter
                  </button>
                </div>
              )}

              {/* Headers Tab */}
              {activeTab === 'headers' && (
                <div className="space-y-2">
                  {request.headers.map((header) => (
                    <div key={header.id} className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={header.enabled}
                        onChange={(e) =>
                          updateKeyValuePair('headers', header.id, 'enabled', e.target.checked)
                        }
                        className="rounded"
                      />
                      <input
                        type="text"
                        value={header.key}
                        onChange={(e) =>
                          updateKeyValuePair('headers', header.id, 'key', e.target.value)
                        }
                        placeholder="Header name"
                        className="flex-1"
                      />
                      <input
                        type="text"
                        value={header.value}
                        onChange={(e) =>
                          updateKeyValuePair('headers', header.id, 'value', e.target.value)
                        }
                        placeholder="Value"
                        className="flex-1"
                      />
                      <button
                        onClick={() => removeKeyValuePair('headers', header.id)}
                        className="p-2 text-gray-500 hover:text-red-400"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                  <button
                    onClick={() => addKeyValuePair('headers')}
                    className="text-sm text-gray-500 hover:text-gray-300 flex items-center gap-1"
                  >
                    <Plus size={14} />
                    Add header
                  </button>
                </div>
              )}

              {/* Auth Tab */}
              {activeTab === 'auth' && (
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs text-gray-400 mb-1">Type</label>
                    <select
                      value={request.authType}
                      onChange={(e) =>
                        setRequest((prev) => ({ ...prev, authType: e.target.value as AuthType }))
                      }
                      className="w-full"
                    >
                      <option value="none">No Auth</option>
                      <option value="basic">Basic Auth</option>
                      <option value="bearer">Bearer Token</option>
                      <option value="apikey">API Key</option>
                    </select>
                  </div>

                  {request.authType === 'basic' && (
                    <>
                      <div>
                        <label className="block text-xs text-gray-400 mb-1">Username</label>
                        <input
                          type="text"
                          value={request.authConfig.username || ''}
                          onChange={(e) =>
                            setRequest((prev) => ({
                              ...prev,
                              authConfig: { ...prev.authConfig, username: e.target.value },
                            }))
                          }
                          className="w-full"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-gray-400 mb-1">Password</label>
                        <input
                          type="password"
                          value={request.authConfig.password || ''}
                          onChange={(e) =>
                            setRequest((prev) => ({
                              ...prev,
                              authConfig: { ...prev.authConfig, password: e.target.value },
                            }))
                          }
                          className="w-full"
                        />
                      </div>
                    </>
                  )}

                  {request.authType === 'bearer' && (
                    <div>
                      <label className="block text-xs text-gray-400 mb-1">Token</label>
                      <input
                        type="text"
                        value={request.authConfig.token || ''}
                        onChange={(e) =>
                          setRequest((prev) => ({
                            ...prev,
                            authConfig: { ...prev.authConfig, token: e.target.value },
                          }))
                        }
                        placeholder="Enter token"
                        className="w-full font-mono"
                      />
                    </div>
                  )}

                  {request.authType === 'apikey' && (
                    <>
                      <div>
                        <label className="block text-xs text-gray-400 mb-1">Key</label>
                        <input
                          type="text"
                          value={request.authConfig.apiKeyName || ''}
                          onChange={(e) =>
                            setRequest((prev) => ({
                              ...prev,
                              authConfig: { ...prev.authConfig, apiKeyName: e.target.value },
                            }))
                          }
                          placeholder="X-API-Key"
                          className="w-full"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-gray-400 mb-1">Value</label>
                        <input
                          type="text"
                          value={request.authConfig.apiKeyValue || ''}
                          onChange={(e) =>
                            setRequest((prev) => ({
                              ...prev,
                              authConfig: { ...prev.authConfig, apiKeyValue: e.target.value },
                            }))
                          }
                          className="w-full font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-gray-400 mb-1">Add to</label>
                        <select
                          value={request.authConfig.apiKeyLocation || 'header'}
                          onChange={(e) =>
                            setRequest((prev) => ({
                              ...prev,
                              authConfig: {
                                ...prev.authConfig,
                                apiKeyLocation: e.target.value as 'header' | 'query',
                              },
                            }))
                          }
                          className="w-full"
                        >
                          <option value="header">Header</option>
                          <option value="query">Query Params</option>
                        </select>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* Body Tab */}
              {activeTab === 'body' && (
                <div className="space-y-4">
                  <div className="flex gap-4">
                    {(['none', 'json', 'raw'] as BodyType[]).map((type) => (
                      <label key={type} className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="radio"
                          name="bodyType"
                          checked={request.bodyType === type}
                          onChange={() => setRequest((prev) => ({ ...prev, bodyType: type }))}
                          className="text-blue-500"
                        />
                        <span className="text-sm capitalize">{type}</span>
                      </label>
                    ))}
                  </div>

                  {request.bodyType !== 'none' && (
                    <textarea
                      value={request.body}
                      onChange={(e) => setRequest((prev) => ({ ...prev, body: e.target.value }))}
                      placeholder={request.bodyType === 'json' ? '{\n  "key": "value"\n}' : 'Request body'}
                      className="w-full h-64 font-mono text-sm resize-none"
                    />
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Response Panel */}
          <div className="w-1/2 flex flex-col">
            <div className="p-3 border-b border-gray-800 flex items-center justify-between">
              <span className="text-sm text-gray-400">Response</span>
              {response && (
                <div className="flex items-center gap-4 text-xs">
                  <span
                    className={`px-2 py-0.5 rounded ${
                      response.status < 300
                        ? 'bg-green-900/50 text-green-400'
                        : response.status < 400
                        ? 'bg-yellow-900/50 text-yellow-400'
                        : 'bg-red-900/50 text-red-400'
                    }`}
                  >
                    {response.status} {response.statusText}
                  </span>
                  <span className="text-gray-500 flex items-center gap-1">
                    <Clock size={12} />
                    {response.time}ms
                  </span>
                  <span className="text-gray-500">{formatBytes(response.size)}</span>
                </div>
              )}
            </div>

            {error && (
              <div className="p-4 bg-red-900/20 border-b border-red-800 text-red-400 text-sm">
                {error}
              </div>
            )}

            {response && (
              <>
                <div className="tab-list">
                  <button
                    className={`tab ${responseTab === 'body' ? 'active' : ''}`}
                    onClick={() => setResponseTab('body')}
                  >
                    Body
                  </button>
                  <button
                    className={`tab ${responseTab === 'headers' ? 'active' : ''}`}
                    onClick={() => setResponseTab('headers')}
                  >
                    Headers ({Object.keys(response.headers).length})
                  </button>
                </div>

                <div className="flex-1 overflow-auto p-4">
                  {responseTab === 'body' && (
                    <div className="relative">
                      <button
                        onClick={() => copyToClipboard(response.body)}
                        className="absolute top-2 right-2 p-2 bg-gray-700 rounded hover:bg-gray-600"
                        title="Copy"
                      >
                        <Copy size={14} />
                      </button>
                      <pre className="text-sm font-mono text-gray-300 whitespace-pre-wrap">
                        {response.body}
                      </pre>
                    </div>
                  )}

                  {responseTab === 'headers' && (
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Header</th>
                          <th>Value</th>
                        </tr>
                      </thead>
                      <tbody>
                        {Object.entries(response.headers).map(([key, value]) => (
                          <tr key={key}>
                            <td className="font-mono text-blue-400">{key}</td>
                            <td className="font-mono">{value}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </>
            )}

            {!response && !error && (
              <div className="flex-1 flex items-center justify-center text-gray-500">
                <div className="text-center">
                  <Send size={48} className="mx-auto mb-4 opacity-20" />
                  <p>Enter a URL and click Send to make a request</p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default RestClientPage;
