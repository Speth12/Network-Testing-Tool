import React, { useState } from 'react';
import { Play, RefreshCw, Shield, ShieldAlert, Copy, Check } from 'lucide-react';

type RawTab = 'https' | 'tls' | 'udp' | 'tcp';

// ─── HTTPS Tab ────────────────────────────────────────────────────────────────
function HttpsTab() {
  const [url, setUrl] = useState('https://192.168.1.10');
  const [method, setMethod] = useState('GET');
  const [headersText, setHeadersText] = useState('');
  const [body, setBody] = useState('');
  const [rejectUnauthorized, setRejectUnauthorized] = useState(false);
  const [timeout, setTimeout_] = useState(10000);
  const [result, setResult] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async () => {
    setIsLoading(true);
    setError(null);
    setResult(null);
    try {
      let headers: Record<string, string> = {};
      if (headersText.trim()) {
        headersText.split('\n').forEach((line) => {
          const idx = line.indexOf(':');
          if (idx > 0) {
            headers[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
          }
        });
      }
      const res = await (window as any).electronAPI.raw.httpsRequest({
        url,
        method,
        headers,
        body: body || undefined,
        rejectUnauthorized,
        timeout,
      });
      setResult(res);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const statusColor = (status: number) => {
    if (status >= 200 && status < 300) return 'text-green-400';
    if (status >= 300 && status < 400) return 'text-yellow-400';
    if (status >= 400) return 'text-red-400';
    return 'text-gray-400';
  };

  return (
    <div className="space-y-4">
      {/* URL + method */}
      <div className="flex gap-2">
        <select value={method} onChange={(e) => setMethod(e.target.value)} className="w-28">
          {['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'].map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
        <input
          type="text"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://host/path"
          className="flex-1"
        />
        <button onClick={send} disabled={isLoading} className="btn btn-primary flex items-center gap-2">
          {isLoading ? <RefreshCw size={16} className="animate-spin" /> : <Play size={16} />}
          Send
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Request options */}
        <div className="space-y-3">
          <div>
            <label className="block text-xs text-gray-400 mb-1">
              Headers (one per line: <span className="font-mono">Key: Value</span>)
            </label>
            <textarea
              value={headersText}
              onChange={(e) => setHeadersText(e.target.value)}
              rows={4}
              placeholder="Content-Type: application/json&#10;Authorization: Bearer token"
              className="w-full font-mono text-xs bg-gray-800 border border-gray-700 rounded p-2 text-gray-300 resize-none"
            />
          </div>
          <div>
            <label className="block text-xs text-gray-400 mb-1">Body</label>
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={4}
              placeholder='{"key": "value"}'
              className="w-full font-mono text-xs bg-gray-800 border border-gray-700 rounded p-2 text-gray-300 resize-none"
            />
          </div>
          <div className="flex items-center gap-4">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={!rejectUnauthorized}
                onChange={(e) => setRejectUnauthorized(!e.target.checked)}
                className="w-4 h-4"
              />
              <span className="text-sm text-gray-300">Accept self-signed certs</span>
            </label>
            <div>
              <label className="text-xs text-gray-400 mr-1">Timeout (ms)</label>
              <input
                type="number"
                value={timeout}
                onChange={(e) => setTimeout_(parseInt(e.target.value))}
                className="w-24 text-sm"
              />
            </div>
          </div>
        </div>

        {/* Response */}
        <div className="space-y-3">
          {error && (
            <div className="p-3 bg-red-900/30 border border-red-800 rounded text-sm text-red-400">
              {error}
            </div>
          )}
          {result && (
            <>
              <div className="flex items-center gap-3">
                <span className={`text-lg font-bold font-mono ${statusColor(result.status)}`}>
                  {result.status}
                </span>
                <span className="text-gray-400">{result.statusText}</span>
                <span className="text-xs text-gray-500 ml-auto">{result.timingMs}ms</span>
              </div>

              {/* TLS Info */}
              {result.tlsInfo && (
                <div className="p-3 bg-blue-900/20 border border-blue-800/40 rounded text-xs space-y-1">
                  <div className="flex items-center gap-2 font-medium text-blue-300 mb-2">
                    {result.tlsInfo.authorized ? (
                      <Shield size={14} className="text-green-400" />
                    ) : (
                      <ShieldAlert size={14} className="text-yellow-400" />
                    )}
                    TLS: {result.tlsInfo.protocol} — {result.tlsInfo.cipher}
                    {!result.tlsInfo.authorized && (
                      <span className="text-yellow-400 ml-1">
                        ({result.tlsInfo.authorizationError})
                      </span>
                    )}
                  </div>
                  <div>
                    <span className="text-gray-400">Subject: </span>
                    {Object.entries(result.tlsInfo.certificate.subject)
                      .map(([k, v]) => `${k}=${v}`)
                      .join(', ')}
                  </div>
                  <div>
                    <span className="text-gray-400">Issuer: </span>
                    {Object.entries(result.tlsInfo.certificate.issuer)
                      .map(([k, v]) => `${k}=${v}`)
                      .join(', ')}
                  </div>
                  <div>
                    <span className="text-gray-400">Valid: </span>
                    {result.tlsInfo.certificate.validFrom} →{' '}
                    {result.tlsInfo.certificate.validTo}
                  </div>
                  <div>
                    <span className="text-gray-400">Fingerprint: </span>
                    <span className="font-mono">{result.tlsInfo.certificate.fingerprint}</span>
                  </div>
                  {result.tlsInfo.certificate.altNames?.length > 0 && (
                    <div>
                      <span className="text-gray-400">SANs: </span>
                      {result.tlsInfo.certificate.altNames.join(', ')}
                    </div>
                  )}
                </div>
              )}

              {/* Response headers */}
              <details>
                <summary className="text-xs text-gray-500 cursor-pointer hover:text-gray-300">
                  Response Headers ({Object.keys(result.headers).length})
                </summary>
                <div className="mt-2 p-2 bg-gray-800 rounded font-mono text-xs space-y-0.5">
                  {Object.entries(result.headers).map(([k, v]) => (
                    <div key={k}>
                      <span className="text-blue-400">{k}: </span>
                      <span className="text-gray-300">{String(v)}</span>
                    </div>
                  ))}
                </div>
              </details>

              {/* Body */}
              <div>
                <label className="block text-xs text-gray-400 mb-1">Body</label>
                <pre className="text-xs font-mono text-gray-300 bg-gray-800 border border-gray-700 rounded p-3 overflow-auto max-h-64 whitespace-pre-wrap">
                  {(() => {
                    try {
                      return JSON.stringify(JSON.parse(result.body), null, 2);
                    } catch {
                      return result.body;
                    }
                  })()}
                </pre>
              </div>
            </>
          )}
          {!result && !error && !isLoading && (
            <div className="p-8 text-center text-gray-500 text-sm">Response will appear here</div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── TLS Probe Tab ────────────────────────────────────────────────────────────
function TlsProbeTab() {
  const [host, setHost] = useState('192.168.1.10');
  const [port, setPort] = useState('443');
  const [timeout, setTimeout_] = useState(5000);
  const [result, setResult] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const probe = async () => {
    setIsLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await (window as any).electronAPI.raw.tlsProbe({
        host,
        port: parseInt(port),
        timeout,
      });
      setResult(res);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const copyFingerprint = () => {
    if (result?.certificate?.fingerprint) {
      navigator.clipboard.writeText(result.certificate.fingerprint);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  };

  const expiryColor = (days: number) => {
    if (days < 0) return 'text-red-400';
    if (days < 30) return 'text-yellow-400';
    return 'text-green-400';
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-2 items-end">
        <div className="flex-1">
          <label className="block text-xs text-gray-400 mb-1">Host</label>
          <input
            type="text"
            value={host}
            onChange={(e) => setHost(e.target.value)}
            placeholder="hostname or IP"
            className="w-full"
          />
        </div>
        <div className="w-24">
          <label className="block text-xs text-gray-400 mb-1">Port</label>
          <input
            type="number"
            value={port}
            onChange={(e) => setPort(e.target.value)}
            className="w-full"
          />
        </div>
        <div className="w-28">
          <label className="block text-xs text-gray-400 mb-1">Timeout (ms)</label>
          <input
            type="number"
            value={timeout}
            onChange={(e) => setTimeout_(parseInt(e.target.value))}
            className="w-full"
          />
        </div>
        <button onClick={probe} disabled={isLoading} className="btn btn-primary flex items-center gap-2">
          {isLoading ? <RefreshCw size={16} className="animate-spin" /> : <Shield size={16} />}
          Probe
        </button>
      </div>

      {error && (
        <div className="p-3 bg-red-900/30 border border-red-800 rounded text-sm text-red-400">
          {error}
        </div>
      )}

      {result && (
        result.connected ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Connection summary */}
            <div className="card p-4 space-y-3">
              <div className="flex items-center gap-2">
                {result.authorized ? (
                  <Shield size={18} className="text-green-400" />
                ) : (
                  <ShieldAlert size={18} className="text-yellow-400" />
                )}
                <span className={`font-medium ${result.authorized ? 'text-green-400' : 'text-yellow-400'}`}>
                  {result.authorized ? 'Certificate Valid' : 'Self-signed / Untrusted'}
                </span>
              </div>
              {result.authorizationError && (
                <div className="text-xs text-yellow-400">{result.authorizationError}</div>
              )}
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-400">Protocol</span>
                  <span className="font-mono">{result.protocol}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-400">Cipher</span>
                  <span className="font-mono text-xs">{result.cipher}</span>
                </div>
              </div>
            </div>

            {/* Certificate details */}
            <div className="card p-4 space-y-2 text-sm">
              <h4 className="text-xs font-medium text-gray-400 uppercase tracking-wider mb-2">Certificate</h4>
              <div>
                <span className="text-gray-400 text-xs">Subject</span>
                <div className="font-mono text-xs mt-0.5">
                  {Object.entries(result.certificate.subject || {})
                    .map(([k, v]) => `${k}=${v}`)
                    .join(', ') || '—'}
                </div>
              </div>
              <div>
                <span className="text-gray-400 text-xs">Issuer</span>
                <div className="font-mono text-xs mt-0.5">
                  {Object.entries(result.certificate.issuer || {})
                    .map(([k, v]) => `${k}=${v}`)
                    .join(', ') || '—'}
                </div>
              </div>
              <div className="flex justify-between items-center">
                <div>
                  <span className="text-gray-400 text-xs">Valid Until</span>
                  <div className="text-xs">{result.certificate.validTo}</div>
                </div>
                <span className={`text-sm font-bold ${expiryColor(result.certificate.daysUntilExpiry)}`}>
                  {result.certificate.daysUntilExpiry > 0
                    ? `${result.certificate.daysUntilExpiry}d left`
                    : 'EXPIRED'}
                </span>
              </div>
              <div>
                <span className="text-gray-400 text-xs">Fingerprint (SHA-1)</span>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="font-mono text-xs truncate flex-1">{result.certificate.fingerprint}</span>
                  <button onClick={copyFingerprint} className="p-1 hover:bg-gray-700 rounded">
                    {copied ? <Check size={12} className="text-green-400" /> : <Copy size={12} className="text-gray-400" />}
                  </button>
                </div>
              </div>
              {result.certificate.altNames?.length > 0 && (
                <div>
                  <span className="text-gray-400 text-xs">Subject Alt Names</span>
                  <div className="font-mono text-xs mt-0.5 text-blue-300">
                    {result.certificate.altNames.join(', ')}
                  </div>
                </div>
              )}
              <div>
                <span className="text-gray-400 text-xs">Serial</span>
                <div className="font-mono text-xs mt-0.5">{result.certificate.serialNumber}</div>
              </div>
            </div>
          </div>
        ) : (
          <div className="p-4 bg-red-900/30 border border-red-800 rounded text-red-400">
            Connection failed: {result.error}
          </div>
        )
      )}

      {!result && !error && !isLoading && (
        <div className="p-8 text-center text-gray-500 text-sm">
          Probe a host to inspect its TLS certificate without making an HTTP request.
        </div>
      )}
    </div>
  );
}

// ─── UDP Tab ──────────────────────────────────────────────────────────────────
function UdpTab() {
  const [host, setHost] = useState('192.168.1.10');
  const [port, setPort] = useState('5000');
  const [payload, setPayload] = useState('');
  const [format, setFormat] = useState<'text' | 'hex'>('text');
  const [waitMs, setWaitMs] = useState(1000);
  const [listenPort, setListenPort] = useState('');
  const [result, setResult] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async () => {
    setIsLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await (window as any).electronAPI.raw.udpSend({
        host,
        port: parseInt(port),
        payload,
        format,
        waitMs,
        listenPort: listenPort ? parseInt(listenPort) : undefined,
      });
      setResult(res);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="col-span-2">
          <label className="block text-xs text-gray-400 mb-1">Host</label>
          <input
            type="text"
            value={host}
            onChange={(e) => setHost(e.target.value)}
            className="w-full"
          />
        </div>
        <div>
          <label className="block text-xs text-gray-400 mb-1">Port</label>
          <input
            type="number"
            value={port}
            onChange={(e) => setPort(e.target.value)}
            className="w-full"
          />
        </div>
        <div>
          <label className="block text-xs text-gray-400 mb-1">Format</label>
          <select value={format} onChange={(e) => setFormat(e.target.value as any)} className="w-full">
            <option value="text">Text (UTF-8)</option>
            <option value="hex">Hex</option>
          </select>
        </div>
      </div>

      <div>
        <label className="block text-xs text-gray-400 mb-1">
          Payload {format === 'hex' ? '(e.g. DE AD BE EF)' : ''}
        </label>
        <textarea
          value={payload}
          onChange={(e) => setPayload(e.target.value)}
          rows={4}
          placeholder={format === 'hex' ? 'DE AD BE EF 00 01' : 'Hello UDP'}
          className="w-full font-mono text-sm bg-gray-800 border border-gray-700 rounded p-2 text-gray-300 resize-none"
        />
      </div>

      <div className="flex items-center gap-4">
        <div>
          <label className="block text-xs text-gray-400 mb-1">Wait for response (ms)</label>
          <input
            type="number"
            value={waitMs}
            onChange={(e) => setWaitMs(parseInt(e.target.value))}
            className="w-28"
          />
          <span className="text-xs text-gray-500 ml-2">0 = fire &amp; forget</span>
        </div>
        <div>
          <label className="block text-xs text-gray-400 mb-1">Listen Port (optional)</label>
          <input
            type="number"
            value={listenPort}
            onChange={(e) => setListenPort(e.target.value)}
            placeholder="random"
            className="w-28"
          />
        </div>
        <div className="mt-5">
          <button onClick={send} disabled={isLoading} className="btn btn-primary flex items-center gap-2">
            {isLoading ? <RefreshCw size={16} className="animate-spin" /> : <Play size={16} />}
            Send
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-red-900/30 border border-red-800 rounded text-sm text-red-400">{error}</div>
      )}

      {result && (
        <div className="card p-4 space-y-2 text-sm">
          <div className="flex items-center gap-3">
            <span className={`font-medium ${result.sent ? 'text-green-400' : 'text-red-400'}`}>
              {result.sent ? `✓ Sent ${result.bytesSent} bytes` : '✗ Send failed'}
            </span>
            {result.error && <span className="text-red-400">{result.error}</span>}
          </div>
          {result.response && (
            <div className="p-3 bg-gray-800 rounded space-y-2">
              <div className="flex items-center justify-between text-xs text-gray-400">
                <span>Response from {result.response.from}:{result.response.port}</span>
                <span>{result.response.timestamp}</span>
              </div>
              <div>
                <label className="text-xs text-gray-500">Text</label>
                <pre className="font-mono text-xs text-gray-300 mt-0.5 whitespace-pre-wrap">{result.response.payload}</pre>
              </div>
              <div>
                <label className="text-xs text-gray-500">Hex</label>
                <pre className="font-mono text-xs text-blue-300 mt-0.5">{result.response.payloadHex}</pre>
              </div>
            </div>
          )}
          {result.sent && !result.response && waitMs > 0 && (
            <div className="text-xs text-gray-500">No response received within {waitMs}ms</div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── TCP Tab ──────────────────────────────────────────────────────────────────
function TcpTab() {
  const [host, setHost] = useState('192.168.1.10');
  const [port, setPort] = useState('502');
  const [payload, setPayload] = useState('');
  const [format, setFormat] = useState<'text' | 'hex'>('hex');
  const [waitMs, setWaitMs] = useState(2000);
  const [timeout, setTimeout_] = useState(5000);
  const [result, setResult] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async () => {
    setIsLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await (window as any).electronAPI.raw.tcpSend({
        host,
        port: parseInt(port),
        payload,
        format,
        waitMs,
        timeout,
      });
      setResult(res);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="col-span-2">
          <label className="block text-xs text-gray-400 mb-1">Host</label>
          <input type="text" value={host} onChange={(e) => setHost(e.target.value)} className="w-full" />
        </div>
        <div>
          <label className="block text-xs text-gray-400 mb-1">Port</label>
          <input type="number" value={port} onChange={(e) => setPort(e.target.value)} className="w-full" />
        </div>
        <div>
          <label className="block text-xs text-gray-400 mb-1">Format</label>
          <select value={format} onChange={(e) => setFormat(e.target.value as any)} className="w-full">
            <option value="text">Text (UTF-8)</option>
            <option value="hex">Hex</option>
          </select>
        </div>
      </div>

      <div>
        <label className="block text-xs text-gray-400 mb-1">
          Payload {format === 'hex' ? '(hex bytes, e.g. 00 01 00 00 00 06 01 03 00 00 00 0A)' : ''}
        </label>
        <textarea
          value={payload}
          onChange={(e) => setPayload(e.target.value)}
          rows={3}
          placeholder={
            format === 'hex'
              ? '00 01 00 00 00 06 01 03 00 00 00 0A  ← Modbus TCP read 10 holding registers'
              : 'Raw text payload'
          }
          className="w-full font-mono text-sm bg-gray-800 border border-gray-700 rounded p-2 text-gray-300 resize-none"
        />
      </div>

      <div className="flex items-center gap-4">
        <div>
          <label className="block text-xs text-gray-400 mb-1">Collect response (ms)</label>
          <input type="number" value={waitMs} onChange={(e) => setWaitMs(parseInt(e.target.value))} className="w-28" />
        </div>
        <div>
          <label className="block text-xs text-gray-400 mb-1">Connect timeout (ms)</label>
          <input type="number" value={timeout} onChange={(e) => setTimeout_(parseInt(e.target.value))} className="w-28" />
        </div>
        <div className="mt-5">
          <button onClick={send} disabled={isLoading} className="btn btn-primary flex items-center gap-2">
            {isLoading ? <RefreshCw size={16} className="animate-spin" /> : <Play size={16} />}
            Send
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-red-900/30 border border-red-800 rounded text-sm text-red-400">{error}</div>
      )}

      {result && (
        <div className="card p-4 space-y-2 text-sm">
          <div className={`font-medium ${result.sent ? 'text-green-400' : 'text-red-400'}`}>
            {result.sent ? `✓ Sent ${result.bytesSent} bytes` : `✗ ${result.error}`}
          </div>
          {result.response && (
            <div className="p-3 bg-gray-800 rounded space-y-2">
              <div className="text-xs text-gray-400">{result.response.timestamp}</div>
              <div>
                <label className="text-xs text-gray-500">Text</label>
                <pre className="font-mono text-xs text-gray-300 mt-0.5 whitespace-pre-wrap">{result.response.payload}</pre>
              </div>
              <div>
                <label className="text-xs text-gray-500">Hex</label>
                <pre className="font-mono text-xs text-blue-300 mt-0.5">{result.response.payloadHex}</pre>
              </div>
            </div>
          )}
          {result.sent && !result.response && (
            <div className="text-xs text-gray-500">No response data received</div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
function RawProtocolPage() {
  const [activeTab, setActiveTab] = useState<RawTab>('https');

  const tabs: { id: RawTab; label: string; desc: string }[] = [
    { id: 'https', label: 'HTTP / HTTPS', desc: 'Full request with TLS details' },
    { id: 'tls', label: 'TLS Probe', desc: 'Certificate inspection only' },
    { id: 'udp', label: 'UDP', desc: 'Send/receive UDP datagrams' },
    { id: 'tcp', label: 'Raw TCP', desc: 'Send/receive raw TCP bytes' },
  ];

  return (
    <div className="p-6 space-y-4">
      {/* Tab bar */}
      <div className="card">
        <div className="tab-list">
          {tabs.map((t) => (
            <button
              key={t.id}
              className={`tab ${activeTab === t.id ? 'active' : ''}`}
              onClick={() => setActiveTab(t.id)}
            >
              <span>{t.label}</span>
              <span className="text-xs text-gray-500 ml-1 hidden lg:inline">— {t.desc}</span>
            </button>
          ))}
        </div>

        <div className="p-4">
          {activeTab === 'https' && <HttpsTab />}
          {activeTab === 'tls' && <TlsProbeTab />}
          {activeTab === 'udp' && <UdpTab />}
          {activeTab === 'tcp' && <TcpTab />}
        </div>
      </div>
    </div>
  );
}

export default RawProtocolPage;
