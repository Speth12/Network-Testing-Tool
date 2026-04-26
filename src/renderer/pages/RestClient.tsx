import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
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
  ShieldOff,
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

  // Skip TLS
  const [skipTls, setSkipTls] = useState(false);

  // Guide / quick-test state
  const [showQuickTest, setShowQuickTest] = useState(true);
  const [showGuide, setShowGuide] = useState(false);
  const [guideIp, setGuideIp] = useState('192.168.1.10');
  const [quickTestMode, setQuickTestMode] = useState<'noauth' | 'auth'>('noauth');
  const [quickTestPathPrefix, setQuickTestPathPrefix] = useState('Arp.Plc.Eclr/');
  const [quickTestVars, setQuickTestVars] = useState('');
  const [quickTestWriteVar, setQuickTestWriteVar] = useState('');
  const [quickTestWriteValue, setQuickTestWriteValue] = useState('0');
  const [quickTestUsername, setQuickTestUsername] = useState('admin');
  const [quickTestPassword, setQuickTestPassword] = useState('admin');
  const [quickTestAuthCode, setQuickTestAuthCode] = useState('');
  const [quickTestToken, setQuickTestToken] = useState('');
  const [quickTestLoading, setQuickTestLoading] = useState<'code' | 'token' | null>(null);
  const [quickTestError, setQuickTestError] = useState<string | null>(null);

  // Prefill host from NetworkScanner "Open In"
  const location = useLocation();
  useEffect(() => {
    const state = location.state as any;
    if (state?.host) {
      setGuideIp(state.host);
      setRequest((prev) => ({ ...prev, url: `https://${state.host}` }));
    }
  }, []);

  const loadGuideRequest = (partial: Partial<RequestConfig> & { token?: string }) => {
    const { token, authConfig, ...rest } = partial as any;
    setRequest((prev) => {
      let newAuthConfig = prev.authConfig;
      if (authConfig !== undefined) {
        newAuthConfig = authConfig;
      } else if (token !== undefined) {
        newAuthConfig = { ...prev.authConfig, token };
      }
      return { ...prev, ...rest, authConfig: newAuthConfig, id: prev.id };
    });
    setResponse(null);
    setError(null);
  };

  // ── Quick Test helpers ──────────────────────────────────────────────────────
  const qtReadUrl = () => {
    const vars = quickTestVars.split(',').map((v) => v.trim()).filter(Boolean).join(',');
    return `https://${guideIp}/_pxc_api/api/variables?pathPrefix=${encodeURIComponent(quickTestPathPrefix)}&paths=${encodeURIComponent(vars)}`;
  };

  const qtWriteBody = () => {
    const raw = quickTestWriteValue.trim();
    const val = !isNaN(Number(raw)) && raw !== '' ? Number(raw) : raw === 'true' ? true : raw === 'false' ? false : raw;
    return JSON.stringify(
      { pathPrefix: quickTestPathPrefix, variables: [{ path: quickTestWriteVar.trim(), value: val, valueType: 'Constant' }] },
      null, 2
    );
  };

  const loadNoAuthRead = () => {
    setRequest((prev) => ({ ...prev, method: 'GET', url: qtReadUrl(), authType: 'none', headers: [], params: [], bodyType: 'none', body: '' }));
    setSkipTls(true);
    setActiveTab('params');
    setResponse(null); setError(null);
  };

  const loadNoAuthWrite = () => {
    setRequest((prev) => ({ ...prev, method: 'PUT', url: `https://${guideIp}/_pxc_api/api/variables/`, authType: 'none', headers: [], params: [], bodyType: 'json', body: qtWriteBody() }));
    setSkipTls(true);
    setActiveTab('body');
    setResponse(null); setError(null);
  };

  const handleGetAuthCode = async () => {
    setQuickTestLoading('code');
    setQuickTestError(null);
    try {
      const result = await window.electronAPI.rest.send({
        method: 'POST',
        url: `https://${guideIp}/_pxc_api/v1.2/auth/auth-token`,
        headers: { 'Content-Type': 'application/json' },
        body: { scope: 'variables' },
        auth: { type: 'basic', username: quickTestUsername, password: quickTestPassword },
        skipTls: true,
      });
      const data = typeof result.data === 'string' ? JSON.parse(result.data) : result.data;
      const code = data?.code ?? data?.token ?? '';
      if (!code) throw new Error(`No code in response: ${JSON.stringify(data)}`);
      setQuickTestAuthCode(code);
      // The auth code from this endpoint IS the usable token on most PLCnext firmware.
      // Step 2 (access-token exchange) is optional — set the token now so reads/writes work immediately.
      setQuickTestToken(code);
    } catch (err: any) {
      setQuickTestError(err.message);
    } finally {
      setQuickTestLoading(null);
    }
  };

  const handleGetAccessToken = async () => {
    setQuickTestLoading('token');
    setQuickTestError(null);
    try {
      const result = await window.electronAPI.rest.send({
        method: 'POST',
        url: `https://${guideIp}/_pxc_api/v1.2/auth/access-token`,
        headers: { 'Content-Type': 'application/json' },
        body: { code: quickTestAuthCode, grant_type: 'authorization_code', username: quickTestUsername, password: quickTestPassword },
        auth: { type: 'none' },
        skipTls: true,
      });
      const data = typeof result.data === 'string' ? JSON.parse(result.data) : result.data;
      const token = data?.access_token ?? '';
      if (!token) throw new Error(`No access_token in response: ${JSON.stringify(data)}`);
      setQuickTestToken(token);
    } catch (err: any) {
      setQuickTestError(err.message);
    } finally {
      setQuickTestLoading(null);
    }
  };

  const loadAuthRead = () => {
    setRequest((prev) => ({ ...prev, method: 'GET', url: qtReadUrl(), authType: 'none', headers: [{ id: 'qt-auth', key: 'Authorization', value: quickTestToken, enabled: true }], params: [], bodyType: 'none', body: '' }));
    setSkipTls(true);
    setActiveTab('headers');
    setResponse(null); setError(null);
  };

  const loadAuthWrite = () => {
    setRequest((prev) => ({ ...prev, method: 'PUT', url: `https://${guideIp}/_pxc_api/api/variables/`, authType: 'none', headers: [{ id: 'qt-auth', key: 'Authorization', value: quickTestToken, enabled: true }], params: [], bodyType: 'json', body: qtWriteBody() }));
    setSkipTls(true);
    setActiveTab('body');
    setResponse(null); setError(null);
  };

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
        skipTls,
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
    <div className="flex flex-col h-full overflow-hidden">
      {/* ── Quick Test Panel ── */}
      <div className="flex-shrink-0 border-b border-gray-800">
        <button
          onClick={() => setShowQuickTest((v) => !v)}
          className="w-full flex items-center gap-2 px-4 py-2 bg-blue-900/30 border-b border-blue-700/50 hover:bg-blue-900/40 transition-colors text-left"
        >
          <span className="text-sm">⚡</span>
          <span className="text-sm font-medium text-blue-300">PLCnext Quick Test</span>
          <span className="text-xs text-blue-400 ml-1">— click to {showQuickTest ? 'collapse' : 'expand'}</span>
          <span className="ml-auto text-blue-400">
            {showQuickTest ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </span>
        </button>

        {showQuickTest && (
          <div className="bg-gray-900/60 px-4 py-3 space-y-3">
            {/* IP + path prefix + mode toggle */}
            <div className="flex items-center gap-3 flex-wrap">
              <div className="flex items-center gap-2">
                <label className="text-xs text-gray-400 whitespace-nowrap">PLC IP</label>
                <input type="text" value={guideIp} onChange={(e) => setGuideIp(e.target.value)}
                  className="font-mono text-xs bg-gray-800 border border-gray-700 rounded px-2 py-1 text-gray-300 w-36" />
              </div>
              <div className="flex items-center gap-2">
                <label className="text-xs text-gray-400 whitespace-nowrap">Path Prefix</label>
                <input type="text" value={quickTestPathPrefix} onChange={(e) => setQuickTestPathPrefix(e.target.value)}
                  className="font-mono text-xs bg-gray-800 border border-gray-700 rounded px-2 py-1 text-gray-300 w-44" />
              </div>
              <div className="flex gap-1 ml-auto">
                <button onClick={() => setQuickTestMode('noauth')}
                  className={`text-xs px-3 py-1 rounded border transition-colors ${quickTestMode === 'noauth' ? 'bg-green-700/50 border-green-600 text-green-300' : 'bg-gray-800 border-gray-700 text-gray-400 hover:text-gray-200'}`}>
                  No Auth
                </button>
                <button onClick={() => setQuickTestMode('auth')}
                  className={`text-xs px-3 py-1 rounded border transition-colors ${quickTestMode === 'auth' ? 'bg-blue-700/50 border-blue-600 text-blue-300' : 'bg-gray-800 border-gray-700 text-gray-400 hover:text-gray-200'}`}>
                  Authenticated
                </button>
              </div>
            </div>

            {quickTestError && (
              <div className="text-xs text-red-400 bg-red-900/20 border border-red-800 rounded px-3 py-1.5">{quickTestError}</div>
            )}

            {/* ── No Auth ── */}
            {quickTestMode === 'noauth' && (
              <div className="space-y-2">
                <p className="text-xs text-gray-500">Works when <span className="font-mono bg-gray-800 px-1 rounded text-blue-300">userAuthenticationRequired: false</span> on the PLC (default on recent firmware).</p>
                <div className="flex items-center gap-2 flex-wrap">
                  <label className="text-xs text-gray-400 w-20 flex-shrink-0">Variable(s)</label>
                  <input type="text" value={quickTestVars} onChange={(e) => setQuickTestVars(e.target.value)} placeholder="iTotal, iCounter"
                    className="font-mono text-xs bg-gray-800 border border-gray-700 rounded px-2 py-1 text-gray-300 flex-1 min-w-32" />
                  <button onClick={loadNoAuthRead} disabled={!quickTestVars.trim()}
                    className="px-2 py-1 bg-green-700/60 hover:bg-green-700 text-white text-xs rounded border border-green-600/50 disabled:opacity-40 whitespace-nowrap">
                    Load Read →
                  </button>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <label className="text-xs text-gray-400 w-20 flex-shrink-0">Write Var</label>
                  <input type="text" value={quickTestWriteVar} onChange={(e) => setQuickTestWriteVar(e.target.value)} placeholder="iTotal"
                    className="font-mono text-xs bg-gray-800 border border-gray-700 rounded px-2 py-1 text-gray-300 w-28" />
                  <span className="text-xs text-gray-500">=</span>
                  <input type="text" value={quickTestWriteValue} onChange={(e) => setQuickTestWriteValue(e.target.value)} placeholder="42"
                    className="font-mono text-xs bg-gray-800 border border-gray-700 rounded px-2 py-1 text-gray-300 w-20" />
                  <button onClick={loadNoAuthWrite} disabled={!quickTestWriteVar.trim()}
                    className="px-2 py-1 bg-orange-700/60 hover:bg-orange-700 text-white text-xs rounded border border-orange-600/50 disabled:opacity-40 whitespace-nowrap">
                    Load Write →
                  </button>
                </div>
              </div>
            )}

            {/* ── Authenticated ── */}
            {quickTestMode === 'auth' && (
              <div className="space-y-2">
                <div className="flex items-center gap-3 flex-wrap">
                  <div className="flex items-center gap-2">
                    <label className="text-xs text-gray-400">Username</label>
                    <input type="text" value={quickTestUsername} onChange={(e) => setQuickTestUsername(e.target.value)}
                      className="font-mono text-xs bg-gray-800 border border-gray-700 rounded px-2 py-1 text-gray-300 w-24" />
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="text-xs text-gray-400">Password</label>
                    <input type="password" value={quickTestPassword} onChange={(e) => setQuickTestPassword(e.target.value)}
                      className="font-mono text-xs bg-gray-800 border border-gray-700 rounded px-2 py-1 text-gray-300 w-28" />
                  </div>
                </div>

                {/* Step 1 */}
                <div className="flex items-center gap-2 flex-wrap">
                  <button onClick={handleGetAuthCode} disabled={quickTestLoading === 'code'}
                    className="flex items-center gap-1.5 px-2 py-1 bg-blue-700/60 hover:bg-blue-700 text-white text-xs rounded border border-blue-600/50 disabled:opacity-50">
                    {quickTestLoading === 'code' && <div className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" />}
                    1. Get Auth Code
                  </button>
                  {quickTestAuthCode && <span className="text-xs text-green-400 font-mono">✓ token ready — Load Read/Write below</span>}
                </div>

                {/* Step 2 — optional JWT exchange */}
                <div className="flex items-center gap-2 flex-wrap">
                  <button onClick={handleGetAccessToken} disabled={quickTestLoading === 'token' || !quickTestAuthCode}
                    className="flex items-center gap-1.5 px-2 py-1 bg-gray-700 hover:bg-gray-600 text-gray-300 text-xs rounded border border-gray-600 disabled:opacity-50">
                    {quickTestLoading === 'token' && <div className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" />}
                    2. Exchange for JWT (optional)
                  </button>
                  <span className="text-xs text-gray-500">Most firmware versions work without this step</span>
                </div>

                {/* Read/Write — only shown once token is obtained */}
                {quickTestToken && (
                  <>
                    <div className="flex items-center gap-2 flex-wrap pt-1 border-t border-gray-800">
                      <label className="text-xs text-gray-400 w-20 flex-shrink-0">Variable(s)</label>
                      <input type="text" value={quickTestVars} onChange={(e) => setQuickTestVars(e.target.value)} placeholder="iTotal, iCounter"
                        className="font-mono text-xs bg-gray-800 border border-gray-700 rounded px-2 py-1 text-gray-300 flex-1 min-w-32" />
                      <button onClick={loadAuthRead} disabled={!quickTestVars.trim()}
                        className="px-2 py-1 bg-green-700/60 hover:bg-green-700 text-white text-xs rounded border border-green-600/50 disabled:opacity-40 whitespace-nowrap">
                        Load Read →
                      </button>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <label className="text-xs text-gray-400 w-20 flex-shrink-0">Write Var</label>
                      <input type="text" value={quickTestWriteVar} onChange={(e) => setQuickTestWriteVar(e.target.value)} placeholder="iTotal"
                        className="font-mono text-xs bg-gray-800 border border-gray-700 rounded px-2 py-1 text-gray-300 w-28" />
                      <span className="text-xs text-gray-500">=</span>
                      <input type="text" value={quickTestWriteValue} onChange={(e) => setQuickTestWriteValue(e.target.value)} placeholder="42"
                        className="font-mono text-xs bg-gray-800 border border-gray-700 rounded px-2 py-1 text-gray-300 w-20" />
                      <button onClick={loadAuthWrite} disabled={!quickTestWriteVar.trim()}
                        className="px-2 py-1 bg-orange-700/60 hover:bg-orange-700 text-white text-xs rounded border border-orange-600/50 disabled:opacity-40 whitespace-nowrap">
                        Load Write →
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Setup Guide (collapsible) ── */}
      <div className="flex-shrink-0 border-b border-gray-800">
        <button
          onClick={() => setShowGuide((v) => !v)}
          className="w-full flex items-center gap-2 px-4 py-2 bg-gray-900/60 hover:bg-gray-800/60 transition-colors text-left"
        >
          <span className="text-sm">📖</span>
          <span className="text-sm font-medium text-gray-400">PLCnext Setup Guide</span>
          <span className="text-xs text-gray-500 ml-1">— click to {showGuide ? 'collapse' : 'expand'}</span>
          <span className="ml-auto text-gray-500">
            {showGuide ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </span>
        </button>

        {showGuide && (
          <div className="overflow-y-auto max-h-96 bg-gray-900/60 px-4 py-3 space-y-4">
            {/* Step 1 */}
            <div className="flex gap-3">
              <div className="flex-shrink-0 bg-blue-600 text-white w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold">1</div>
              <div>
                <p className="text-sm font-medium text-gray-200 mb-1">What is the PLCnext REST Interface?</p>
                <p className="text-xs text-gray-400">
                  The PLCnext REST Data Interface lets you read and write GDS variables over HTTP/HTTPS.
                  No extra software is needed — it is built into every PLCnext controller.
                </p>
              </div>
            </div>

            {/* Step 2 */}
            <div className="flex gap-3">
              <div className="flex-shrink-0 bg-blue-600 text-white w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold">2</div>
              <div>
                <p className="text-sm font-medium text-gray-200 mb-1">Requirements</p>
                <ul className="text-xs text-gray-400 space-y-0.5 list-disc ml-4">
                  <li>PLCnext firmware 2019.9 or newer</li>
                  <li>Your PC must be on the same network as the PLC</li>
                  <li>Default HTTPS port: 443 (sometimes also 8080 for HTTP)</li>
                </ul>
              </div>
            </div>

            {/* Step 3 */}
            <div className="flex gap-3">
              <div className="flex-shrink-0 bg-blue-600 text-white w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold">3</div>
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <p className="text-sm font-medium text-gray-200">PLCnext Engineer Setup</p>
                  <span className="bg-orange-600/80 text-white text-xs px-2 py-0.5 rounded">PLCnext Engineer</span>
                </div>
                <ul className="text-xs text-gray-400 space-y-1 list-disc ml-4">
                  <li>No special project configuration is required to use REST. The REST server runs automatically.</li>
                  <li>Your IEC 61131-3 variables must be declared as <span className="font-mono bg-gray-800 px-1 rounded text-blue-300 text-xs">OUT</span> or <span className="font-mono bg-gray-800 px-1 rounded text-blue-300 text-xs">IN/OUT</span> ports so they are published to the Global Data Space (GDS).</li>
                  <li>In your program block, right-click a variable → Properties → set Usage to <span className="font-mono bg-gray-800 px-1 rounded text-blue-300 text-xs">OUT</span> or <span className="font-mono bg-gray-800 px-1 rounded text-blue-300 text-xs">IN/OUT</span>.</li>
                  <li>After downloading the project, the variables will be accessible via REST.</li>
                </ul>
              </div>
            </div>

            {/* Step 4 */}
            <div className="flex gap-3">
              <div className="flex-shrink-0 bg-blue-600 text-white w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold">4</div>
              <div>
                <p className="text-sm font-medium text-gray-200 mb-1">Handle the HTTPS Certificate</p>
                <p className="text-xs text-gray-400 mb-1">
                  PLCnext uses a self-signed HTTPS certificate. Your browser will warn about it, but this tool handles it automatically.
                </p>
                <ul className="text-xs text-gray-400 space-y-0.5 list-disc ml-4 mb-2">
                  <li>
                    In this tool: set Auth → Basic Auth, Username:{' '}
                    <span className="font-mono bg-gray-800 px-1 rounded text-blue-300 text-xs">admin</span>,
                    Password: (check the label on your PLC — default is often{' '}
                    <span className="font-mono bg-gray-800 px-1 rounded text-blue-300 text-xs">admin</span>)
                  </li>
                </ul>
                <div className="bg-amber-900/30 border border-amber-700/50 rounded px-3 py-2 text-xs text-amber-300">
                  ⚠ The first time you connect, you may get a certificate error. If so, visit{' '}
                  <span className="font-mono bg-gray-800 px-1 rounded text-blue-300 text-xs">https://[PLC_IP]</span>{' '}
                  in your browser, accept the certificate, then come back here.
                </div>
              </div>
            </div>

            {/* Step 5 */}
            <div className="flex gap-3">
              <div className="flex-shrink-0 bg-blue-600 text-white w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold">5</div>
              <div>
                <p className="text-sm font-medium text-gray-200 mb-1">Authenticate (2-step)</p>
                <p className="text-xs text-gray-400 mb-1">
                  Step A — get a short-lived <span className="font-mono text-blue-300">code</span>:
                  POST <span className="font-mono text-blue-300">/_pxc_api/v1.2/auth/auth-token</span> with Basic Auth + body <span className="font-mono text-blue-300">{"{ \"scope\": \"variables\" }"}</span>
                </p>
                <p className="text-xs text-gray-400">
                  Step B — exchange for <span className="font-mono text-blue-300">access_token</span>:
                  POST <span className="font-mono text-blue-300">/_pxc_api/v1.2/auth/access-token</span> with body <span className="font-mono text-blue-300">{"{ \"code\": \"...\", \"grant_type\": \"authorization_code\", \"username\": \"...\", \"password\": \"...\" }"}</span>
                </p>
                <p className="text-xs text-gray-500 mt-1">Use the <span className="font-mono bg-gray-800 px-1 rounded text-blue-300 text-xs">⚡ PLCnext Quick Test → Authenticated</span> tab above to run this automatically.</p>
              </div>
            </div>

            {/* Step 6 */}
            <div className="flex gap-3">
              <div className="flex-shrink-0 bg-blue-600 text-white w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold">6</div>
              <div>
                <p className="text-sm font-medium text-gray-200 mb-1">Read Variable(s)</p>
                <button
                  onClick={() => {
                    loadGuideRequest({
                      method: 'GET',
                      url: `https://${guideIp}/_pxc_api/api/variables?pathPrefix=Arp.Plc.Eclr/&paths=iTotal`,
                      authType: 'none',
                      headers: [{ id: 'guide-auth', key: 'Authorization', value: '', enabled: true }],
                      bodyType: 'none',
                      body: '',
                    });
                    setSkipTls(true);
                    setActiveTab('headers');
                  }}
                  className="px-2 py-1 bg-blue-700/60 hover:bg-blue-700 text-white text-xs rounded border border-blue-600/50 mb-1"
                >
                  Load Example
                </button>
                <p className="text-xs text-gray-500">
                  Set the <span className="font-mono bg-gray-800 px-1 rounded text-blue-300 text-xs">Authorization</span> header value to your <span className="font-mono text-blue-300 text-xs">access_token</span> (no "Bearer" prefix).
                  Replace <span className="font-mono bg-gray-800 px-1 rounded text-blue-300 text-xs">iTotal</span> with your variable name. Comma-separate multiple: <span className="font-mono bg-gray-800 px-1 rounded text-blue-300 text-xs">iTotal,iCounter</span>
                </p>
              </div>
            </div>

            {/* Step 7 */}
            <div className="flex gap-3">
              <div className="flex-shrink-0 bg-blue-600 text-white w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold">7</div>
              <div>
                <p className="text-sm font-medium text-gray-200 mb-1">Write a Variable</p>
                <button
                  onClick={() => {
                    loadGuideRequest({
                      method: 'PUT',
                      url: `https://${guideIp}/_pxc_api/api/variables/`,
                      bodyType: 'json',
                      body: '{\n  "pathPrefix": "Arp.Plc.Eclr/",\n  "variables": [\n    { "path": "iTotal", "value": 42, "valueType": "Constant" }\n  ]\n}',
                      authType: 'none',
                      headers: [{ id: 'guide-auth', key: 'Authorization', value: '', enabled: true }],
                    });
                    setSkipTls(true);
                    setActiveTab('body');
                  }}
                  className="px-2 py-1 bg-blue-700/60 hover:bg-blue-700 text-white text-xs rounded border border-blue-600/50 mb-1"
                >
                  Load Example
                </button>
                <p className="text-xs text-gray-500">
                  Fill in the <span className="font-mono bg-gray-800 px-1 rounded text-blue-300 text-xs">Authorization</span> header with your token. Change <span className="font-mono text-blue-300 text-xs">iTotal</span> and the value as needed.
                </p>
              </div>
            </div>

            {/* Step 8 */}
            <div className="flex gap-3">
              <div className="flex-shrink-0 bg-blue-600 text-white w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold">8</div>
              <div>
                <p className="text-sm font-medium text-gray-200 mb-1">Discover Variables (Data Dictionary)</p>
                <button
                  onClick={() => {
                    loadGuideRequest({
                      method: 'GET',
                      url: `https://${guideIp}/ehmi/data.dictionary.json`,
                      authType: 'none',
                      headers: [{ id: 'guide-auth', key: 'Authorization', value: '', enabled: true }],
                      bodyType: 'none',
                      body: '',
                    });
                    setSkipTls(true);
                    setActiveTab('headers');
                  }}
                  className="px-2 py-1 bg-blue-700/60 hover:bg-blue-700 text-white text-xs rounded border border-blue-600/50 mb-1"
                >
                  Load Example
                </button>
                <p className="text-xs text-gray-500">
                  Returns all published GDS variables. Response is <span className="font-mono text-blue-300 text-xs">HmiVariables2</span> array — variable names are in <span className="font-mono text-blue-300 text-xs">Arp.Plc.Eclr/varName</span> format.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── Existing Main Content ── */}
      <div className="flex h-full overflow-hidden flex-1">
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

              <label
                title="Skip TLS certificate verification (for self-signed certs)"
                className={`flex items-center gap-1.5 px-2 py-1 rounded border cursor-pointer text-xs select-none ${
                  skipTls
                    ? 'bg-orange-900/50 border-orange-600/70 text-orange-300'
                    : 'bg-gray-800 border-gray-700 text-gray-500 hover:text-gray-300'
                }`}
              >
                <input
                  type="checkbox"
                  checked={skipTls}
                  onChange={(e) => setSkipTls(e.target.checked)}
                  className="sr-only"
                />
                <ShieldOff size={13} />
                <span>Skip TLS</span>
              </label>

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
    </div>
  );
}

export default RestClientPage;
