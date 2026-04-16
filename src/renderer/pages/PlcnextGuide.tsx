import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle,
  Circle,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Shield,
  ShieldOff,
  Copy,
  Check,
  ArrowRight,
  Terminal,
  Globe,
  Lock,
} from 'lucide-react';

type SecurityMode = 'none' | 'tls';

interface StepProps {
  number: number;
  title: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
}

function Step({ number, title, children, defaultOpen = false }: StepProps) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="card overflow-hidden">
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center gap-3 p-4 text-left hover:bg-gray-800/50 transition-colors"
      >
        <div className="w-7 h-7 rounded-full bg-blue-600 text-white text-sm font-bold flex items-center justify-center shrink-0">
          {number}
        </div>
        <span className="font-medium text-gray-200 flex-1">{title}</span>
        {open ? <ChevronDown size={16} className="text-gray-500" /> : <ChevronRight size={16} className="text-gray-500" />}
      </button>
      {open && <div className="px-4 pb-4 border-t border-gray-800 pt-3 space-y-3">{children}</div>}
    </div>
  );
}

function CodeBlock({ code, lang = '' }: { code: string; lang?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <div className="relative group">
      <pre className="bg-gray-950 border border-gray-700 rounded p-3 text-xs font-mono text-gray-300 overflow-x-auto whitespace-pre-wrap">
        {code}
      </pre>
      <button
        onClick={copy}
        className="absolute top-2 right-2 p-1 rounded bg-gray-800 opacity-0 group-hover:opacity-100 transition-opacity"
      >
        {copied ? <Check size={12} className="text-green-400" /> : <Copy size={12} className="text-gray-400" />}
      </button>
    </div>
  );
}

function Note({ type, children }: { type: 'info' | 'warning' | 'tip'; children: React.ReactNode }) {
  const styles = {
    info: 'bg-blue-900/20 border-blue-700/40 text-blue-300',
    warning: 'bg-yellow-900/20 border-yellow-700/40 text-yellow-300',
    tip: 'bg-green-900/20 border-green-700/40 text-green-300',
  };
  const labels = { info: 'ℹ Info', warning: '⚠ Warning', tip: '✓ Tip' };
  return (
    <div className={`border rounded p-3 text-xs ${styles[type]}`}>
      <span className="font-semibold mr-1">{labels[type]}:</span>
      {children}
    </div>
  );
}

function PlcnextGuidePage() {
  const navigate = useNavigate();
  const [security, setSecurity] = useState<SecurityMode>('none');
  const [plcIp, setPlcIp] = useState('192.168.1.10');

  const baseUrl = security === 'tls' ? `https://${plcIp}` : `http://${plcIp}`;
  const curlOpts = security === 'tls' ? '--insecure ' : '';
  const port = security === 'tls' ? ':443' : ':80';

  const openRest = (prefilledUrl?: string, prefilledBody?: string) => {
    navigate('/rest', {
      state: {
        url: prefilledUrl,
        body: prefilledBody,
        host: plcIp,
      },
    });
  };

  return (
    <div className="p-6 space-y-6 max-w-4xl">
      {/* Header */}
      <div className="card p-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-white mb-1">PLCnext REST Interface Guide</h2>
            <p className="text-sm text-gray-400">
              Step-by-step instructions for testing the PLCnext Engineer REST API
              (PLCnext Runtime ≥ 2021.0 / AXC F 2152, AXC F 3152, EPC 1502, EPC 1522).
            </p>
          </div>
        </div>

        {/* Security toggle + IP */}
        <div className="flex items-center gap-4 mt-4 pt-4 border-t border-gray-800">
          <div>
            <label className="block text-xs text-gray-400 mb-1">PLC IP Address</label>
            <input
              type="text"
              value={plcIp}
              onChange={(e) => setPlcIp(e.target.value)}
              className="w-40"
            />
          </div>

          <div>
            <label className="block text-xs text-gray-400 mb-2">Security Mode</label>
            <div className="flex rounded overflow-hidden border border-gray-700">
              <button
                onClick={() => setSecurity('none')}
                className={`flex items-center gap-2 px-4 py-2 text-sm transition-colors ${
                  security === 'none'
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-800 text-gray-400 hover:bg-gray-700'
                }`}
              >
                <ShieldOff size={14} />
                No TLS (HTTP)
              </button>
              <button
                onClick={() => setSecurity('tls')}
                className={`flex items-center gap-2 px-4 py-2 text-sm transition-colors ${
                  security === 'tls'
                    ? 'bg-green-700 text-white'
                    : 'bg-gray-800 text-gray-400 hover:bg-gray-700'
                }`}
              >
                <Shield size={14} />
                TLS (HTTPS)
              </button>
            </div>
          </div>

          <div className="mt-4 text-xs text-gray-500 self-end pb-1">
            Base URL:{' '}
            <span className="font-mono text-blue-400">
              {baseUrl}{port}
            </span>
          </div>
        </div>

        {security === 'none' && (
          <Note type="warning">
            HTTP mode sends credentials in plaintext. Only use this on a trusted, isolated network
            (e.g. direct Ethernet connection). Enable TLS for production networks.
          </Note>
        )}
        {security === 'tls' && (
          <Note type="info">
            PLCnext uses a self-signed certificate by default. Use{' '}
            <span className="font-mono">--insecure</span> in curl, or accept the cert in the REST
            client. You can inspect the cert with the TLS Probe tool.
          </Note>
        )}
      </div>

      {/* Steps */}
      <Step number={1} title="Enable the REST interface on the PLC" defaultOpen>
        <p className="text-sm text-gray-300">
          The REST interface is enabled by default in PLCnext Runtime. Verify it is running:
        </p>
        <ol className="text-sm text-gray-300 space-y-1 list-decimal ml-5">
          <li>
            Open the PLCnext Engineer project or the PLCnext web-based management (WBM) at{' '}
            <span className="font-mono text-blue-400">{baseUrl}{port}</span>
          </li>
          <li>Go to <strong>Security → Users</strong> and ensure at least one user exists with the <strong>PLCnext</strong> role.</li>
          <li>Confirm the <strong>Ehmi</strong> or <strong>Rest</strong> service is shown as running in the WBM Services page.</li>
        </ol>
        <Note type="tip">
          Default credentials for a factory-reset PLC: user <span className="font-mono">admin</span>,
          password printed on the device label (or <span className="font-mono">plcnext</span> on older firmware).
        </Note>
      </Step>

      <Step number={2} title="Authenticate — get a JWT token">
        <p className="text-sm text-gray-300">
          All REST API calls require a Bearer token obtained from the auth endpoint.
        </p>

        <div className="space-y-2">
          <p className="text-xs text-gray-400 font-medium">Endpoint</p>
          <CodeBlock code={`POST ${baseUrl}${port}/wbm/api/tokens`} />

          <p className="text-xs text-gray-400 font-medium">Request body</p>
          <CodeBlock
            code={JSON.stringify({ username: 'admin', password: 'plcnext' }, null, 2)}
            lang="json"
          />

          <p className="text-xs text-gray-400 font-medium">curl example</p>
          <CodeBlock
            code={`curl ${curlOpts}-s -X POST ${baseUrl}${port}/wbm/api/tokens \\
  -H "Content-Type: application/json" \\
  -d '{"username":"admin","password":"plcnext"}'`}
          />

          <p className="text-xs text-gray-400 font-medium">Expected response</p>
          <CodeBlock
            code={`{
  "access_token": "eyJhbGciOiJSUzI1NiIsInR5...",
  "token_type": "Bearer",
  "expires_in": 3600
}`}
            lang="json"
          />
        </div>

        <Note type="tip">
          Copy the <span className="font-mono">access_token</span> value — you will use it as{' '}
          <span className="font-mono">Authorization: Bearer &lt;token&gt;</span> in every subsequent request.
        </Note>

        <button
          onClick={() =>
            openRest(
              `${baseUrl}${port}/wbm/api/tokens`,
              JSON.stringify({ username: 'admin', password: 'plcnext' }, null, 2)
            )
          }
          className="btn btn-secondary flex items-center gap-2 text-sm"
        >
          <Globe size={14} />
          Try in REST Client
          <ArrowRight size={14} />
        </button>
      </Step>

      <Step number={3} title="Read PLC status information">
        <p className="text-sm text-gray-300">
          Use the token to query PLC runtime info.
        </p>

        <CodeBlock
          code={`curl ${curlOpts}-s -X GET ${baseUrl}${port}/wbm/api/device/plcstate \\
  -H "Authorization: Bearer <your_token>"`}
        />

        <CodeBlock
          code={`{
  "plcState": "Running",
  "firmwareVersion": "2024.0.0 LTS",
  "serialNumber": "12345678"
}`}
          lang="json"
        />

        <button
          onClick={() => openRest(`${baseUrl}${port}/wbm/api/device/plcstate`)}
          className="btn btn-secondary flex items-center gap-2 text-sm"
        >
          <Globe size={14} />
          Try in REST Client
          <ArrowRight size={14} />
        </button>
      </Step>

      <Step number={4} title="Read a GDS variable via Data Access REST">
        <p className="text-sm text-gray-300">
          The Data Access REST endpoint reads and writes GDS (Global Data Space) process variables.
          Variable paths use the format <span className="font-mono text-blue-300">ComponentName/ProgramName.VariableName</span>{' '}
          or <span className="font-mono text-blue-300">Arp.Plc.Eclr/varName</span> for simple top-level variables.
        </p>

        <div className="space-y-2">
          <p className="text-xs text-gray-400 font-medium">Read single variable</p>
          <CodeBlock
            code={`GET ${baseUrl}${port}/ehmi/api/dataccess/variables/Arp.Plc.Eclr%2FmyVar

Authorization: Bearer <token>`}
          />

          <p className="text-xs text-gray-400 font-medium">Response</p>
          <CodeBlock
            code={`{
  "portName": "Arp.Plc.Eclr/myVar",
  "value": 42,
  "dataType": "INT16",
  "error": "None"
}`}
            lang="json"
          />
        </div>

        <Note type="info">
          The <span className="font-mono">/</span> in the port name must be URL-encoded as{' '}
          <span className="font-mono">%2F</span>. Some PLCnext firmware versions use{' '}
          <span className="font-mono">/ehmi/api/dataccess</span> (note single c) — check your firmware docs.
        </Note>

        <button
          onClick={() =>
            openRest(`${baseUrl}${port}/ehmi/api/dataccess/variables/Arp.Plc.Eclr%2FmyVar`)
          }
          className="btn btn-secondary flex items-center gap-2 text-sm"
        >
          <Globe size={14} />
          Try in REST Client
          <ArrowRight size={14} />
        </button>
      </Step>

      <Step number={5} title="Write a GDS variable">
        <p className="text-sm text-gray-300">
          Variables can be written using a <span className="font-mono">PUT</span> or{' '}
          <span className="font-mono">PATCH</span> request.
        </p>

        <CodeBlock
          code={`PUT ${baseUrl}${port}/ehmi/api/dataccess/variables/Arp.Plc.Eclr%2FmyVar
Authorization: Bearer <token>
Content-Type: application/json

{
  "value": 99
}`}
        />

        <CodeBlock
          code={`{
  "portName": "Arp.Plc.Eclr/myVar",
  "error": "None"
}`}
          lang="json"
        />

        <Note type="warning">
          Writing to output variables from external REST clients only works while the PLC is in
          <strong> Running</strong> state and the variable is not locked by a higher-priority task.
        </Note>

        <button
          onClick={() =>
            openRest(
              `${baseUrl}${port}/ehmi/api/dataccess/variables/Arp.Plc.Eclr%2FmyVar`,
              JSON.stringify({ value: 99 }, null, 2)
            )
          }
          className="btn btn-secondary flex items-center gap-2 text-sm"
        >
          <Globe size={14} />
          Try in REST Client
          <ArrowRight size={14} />
        </button>
      </Step>

      <Step number={6} title="Control PLC state (Start / Stop)">
        <p className="text-sm text-gray-300">
          You can change the PLC run state via the WBM API.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <p className="text-xs text-gray-400 font-medium mb-1">Start PLC</p>
            <CodeBlock
              code={`POST ${baseUrl}${port}/wbm/api/device/plcstate
Authorization: Bearer <token>
Content-Type: application/json

{"plcState": "Running"}`}
            />
          </div>
          <div>
            <p className="text-xs text-gray-400 font-medium mb-1">Stop PLC</p>
            <CodeBlock
              code={`POST ${baseUrl}${port}/wbm/api/device/plcstate
Authorization: Bearer <token>
Content-Type: application/json

{"plcState": "Stopped"}`}
            />
          </div>
        </div>

        <Note type="warning">
          Stopping a PLC in a production environment will halt all controlled processes.
          Only do this during commissioning or maintenance windows.
        </Note>
      </Step>

      <Step number={7} title="List available GDS variables (discovery)">
        <p className="text-sm text-gray-300">
          To discover what variables exist, query the variable directory:
        </p>

        <CodeBlock
          code={`GET ${baseUrl}${port}/ehmi/api/dataccess/variables
Authorization: Bearer <token>`}
        />

        <p className="text-sm text-gray-300 mt-2">
          This returns a list of all GDS port names accessible to the current user. You can then
          use each <span className="font-mono">portName</span> to read or write individual values.
        </p>

        <button
          onClick={() => openRest(`${baseUrl}${port}/ehmi/api/dataccess/variables`)}
          className="btn btn-secondary flex items-center gap-2 text-sm"
        >
          <Globe size={14} />
          Try in REST Client
          <ArrowRight size={14} />
        </button>
      </Step>

      <Step number={8} title="TLS certificate handling (HTTPS mode)">
        <p className="text-sm text-gray-300">
          PLCnext ships with a self-signed certificate. For production use, you should replace it
          with a CA-signed certificate via the WBM. For testing:
        </p>
        <ol className="text-sm text-gray-300 space-y-2 list-decimal ml-5">
          <li>
            Use the <strong>TLS Probe</strong> tab (Raw Protocol tool) to inspect the certificate
            fingerprint before trusting it.
          </li>
          <li>
            In the REST Client, enable <strong>Accept self-signed certs</strong> to bypass verification.
          </li>
          <li>
            In production, upload a proper certificate via{' '}
            <span className="font-mono">{baseUrl}{port}/wbm/api/security/certificates</span>.
          </li>
        </ol>

        <Note type="tip">
          To replace the PLCnext certificate: WBM → Security → Certificates → Upload. The new cert
          takes effect after a reboot.
        </Note>
      </Step>

      <Step number={9} title="Common error codes">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-gray-500 border-b border-gray-700">
                <th className="pb-2 pr-4">HTTP Status</th>
                <th className="pb-2 pr-4">Meaning</th>
                <th className="pb-2">Fix</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800">
              {[
                ['401 Unauthorized', 'Missing or expired Bearer token', 'Re-authenticate at /wbm/api/tokens'],
                ['403 Forbidden', 'User lacks required role', 'Add PLCnext or Admin role to the user'],
                ['404 Not Found', 'Variable path not found', 'Check portName — path is case-sensitive'],
                ['422 Unprocessable', 'Wrong value type for variable', 'Match dataType (e.g. send INT, not string)'],
                ['503 Service Unavailable', 'REST service not running', 'Check WBM → Services → Ehmi/Rest'],
                ['SSL error', 'Certificate rejected (curl)', 'Add --insecure flag or import cert'],
              ].map(([code, meaning, fix]) => (
                <tr key={code} className="text-gray-400">
                  <td className="py-2 pr-4 font-mono text-red-400 text-xs">{code}</td>
                  <td className="py-2 pr-4 text-xs">{meaning}</td>
                  <td className="py-2 text-xs">{fix}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Step>

      <Step number={10} title="Useful API endpoints reference">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-gray-500 border-b border-gray-700">
                <th className="pb-2 pr-3">Method</th>
                <th className="pb-2 pr-3">Path</th>
                <th className="pb-2">Description</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800 font-mono">
              {[
                ['POST', '/wbm/api/tokens', 'Authenticate, get JWT'],
                ['GET', '/wbm/api/device/plcstate', 'Read PLC run state'],
                ['POST', '/wbm/api/device/plcstate', 'Set PLC run state'],
                ['GET', '/wbm/api/device/information', 'Firmware, serial, hostname'],
                ['GET', '/ehmi/api/dataccess/variables', 'List all GDS variables'],
                ['GET', '/ehmi/api/dataccess/variables/{portName}', 'Read one GDS variable'],
                ['PUT', '/ehmi/api/dataccess/variables/{portName}', 'Write one GDS variable'],
                ['GET', '/wbm/api/security/certificates', 'List TLS certificates'],
                ['GET', '/wbm/api/users', 'List users'],
                ['GET', '/wbm/api/network/interfaces', 'Network config'],
              ].map(([method, path, desc]) => (
                <tr key={path} className="text-gray-400">
                  <td className="py-1.5 pr-3">
                    <span
                      className={`px-1.5 py-0.5 rounded text-xs font-bold ${
                        method === 'GET'
                          ? 'bg-green-900/40 text-green-400'
                          : method === 'POST'
                          ? 'bg-blue-900/40 text-blue-400'
                          : method === 'PUT'
                          ? 'bg-yellow-900/40 text-yellow-400'
                          : 'bg-gray-700 text-gray-300'
                      }`}
                    >
                      {method}
                    </span>
                  </td>
                  <td className="py-1.5 pr-3 text-blue-300">{path}</td>
                  <td className="py-1.5 text-gray-500">{desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Step>
    </div>
  );
}

export default PlcnextGuidePage;
