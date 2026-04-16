import { IpcMain } from 'electron';
import * as https from 'https';
import * as http from 'http';
import * as tls from 'tls';
import * as dgram from 'dgram';
import * as net from 'net';

export function setupRawProtocolHandlers(ipcMain: IpcMain) {

  // ─── HTTPS / TLS request with full certificate inspection ──────────────────
  ipcMain.handle('raw:https-request', async (_event, opts: {
    url: string;
    method: string;
    headers?: Record<string, string>;
    body?: string;
    rejectUnauthorized?: boolean;
    timeout?: number;
  }) => {
    const parsed = new URL(opts.url);
    const isHttps = parsed.protocol === 'https:';
    const port = parsed.port ? parseInt(parsed.port) : (isHttps ? 443 : 80);

    return new Promise<{
      status: number;
      statusText: string;
      headers: Record<string, string | string[]>;
      body: string;
      tlsInfo?: {
        protocol: string;
        cipher: string;
        authorized: boolean;
        authorizationError?: string;
        certificate: {
          subject: Record<string, string>;
          issuer: Record<string, string>;
          validFrom: string;
          validTo: string;
          fingerprint: string;
          serialNumber: string;
          altNames?: string[];
        };
      };
      timingMs: number;
    }>((resolve, reject) => {
      const startTime = Date.now();
      const bodyBuf = opts.body ? Buffer.from(opts.body, 'utf8') : null;

      const reqOptions: https.RequestOptions = {
        hostname: parsed.hostname,
        port,
        path: parsed.pathname + parsed.search,
        method: opts.method || 'GET',
        headers: {
          ...opts.headers,
          ...(bodyBuf ? { 'Content-Length': String(bodyBuf.length) } : {}),
        },
        rejectUnauthorized: opts.rejectUnauthorized !== false,
        timeout: opts.timeout || 10000,
      };

      const handleResponse = (res: http.IncomingMessage, socket?: tls.TLSSocket) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          const body = Buffer.concat(chunks).toString('utf8');
          const timingMs = Date.now() - startTime;

          let tlsInfo: any = undefined;
          if (socket && isHttps) {
            const cert = socket.getPeerCertificate(true);
            const altNames = cert?.subjectaltname
              ? cert.subjectaltname.split(', ').map((s) => s.replace(/^DNS:|^IP Address:/, ''))
              : undefined;
            tlsInfo = {
              protocol: socket.getProtocol() || 'unknown',
              cipher: socket.getCipher()?.name || 'unknown',
              authorized: socket.authorized,
              authorizationError: socket.authorizationError ? String(socket.authorizationError) : undefined,
              certificate: {
                subject: cert?.subject ?? {},
                issuer: cert?.issuer ?? {},
                validFrom: cert?.valid_from ?? '',
                validTo: cert?.valid_to ?? '',
                fingerprint: cert?.fingerprint ?? '',
                serialNumber: cert?.serialNumber ?? '',
                altNames,
              },
            };
          }

          resolve({
            status: res.statusCode || 0,
            statusText: res.statusMessage || '',
            headers: res.headers as Record<string, string | string[]>,
            body,
            tlsInfo,
            timingMs,
          });
        });
        res.on('error', reject);
      };

      if (isHttps) {
        const req = https.request(reqOptions, (res) => {
          const socket = req.socket as tls.TLSSocket;
          handleResponse(res, socket);
        });
        req.on('error', (e) => reject(new Error(e.message)));
        req.on('timeout', () => { req.destroy(); reject(new Error('Request timed out')); });
        if (bodyBuf) req.write(bodyBuf);
        req.end();
      } else {
        const req = http.request(reqOptions, (res) => handleResponse(res));
        req.on('error', (e) => reject(new Error(e.message)));
        req.on('timeout', () => { req.destroy(); reject(new Error('Request timed out')); });
        if (bodyBuf) req.write(bodyBuf);
        req.end();
      }
    });
  });

  // ─── TLS handshake probe — connect and inspect the certificate only ────────
  ipcMain.handle('raw:tls-probe', async (_event, opts: { host: string; port: number; timeout?: number }) => {
    return new Promise<{
      connected: boolean;
      error?: string;
      protocol?: string;
      cipher?: string;
      authorized?: boolean;
      authorizationError?: string;
      certificate?: {
        subject: Record<string, string>;
        issuer: Record<string, string>;
        validFrom: string;
        validTo: string;
        fingerprint: string;
        serialNumber: string;
        altNames?: string[];
        daysUntilExpiry: number;
      };
    }>((resolve) => {
      const socket = tls.connect(
        {
          host: opts.host,
          port: opts.port,
          rejectUnauthorized: false,
          timeout: opts.timeout || 5000,
        },
        () => {
          const cert = socket.getPeerCertificate(true);
          const altNames = cert?.subjectaltname
            ? cert.subjectaltname.split(', ').map((s) => s.replace(/^DNS:|^IP Address:/, ''))
            : undefined;

          const validTo = cert?.valid_to ? new Date(cert.valid_to) : null;
          const daysUntilExpiry = validTo
            ? Math.ceil((validTo.getTime() - Date.now()) / 86400000)
            : 0;

          resolve({
            connected: true,
            protocol: socket.getProtocol() || 'unknown',
            cipher: socket.getCipher()?.name,
            authorized: socket.authorized,
            authorizationError: socket.authorizationError ? String(socket.authorizationError) : undefined,
            certificate: {
              subject: (cert?.subject ?? {}) as Record<string, string>,
              issuer: (cert?.issuer ?? {}) as Record<string, string>,
              validFrom: cert?.valid_from ?? '',
              validTo: cert?.valid_to ?? '',
              fingerprint: cert?.fingerprint ?? '',
              serialNumber: cert?.serialNumber ?? '',
              altNames,
              daysUntilExpiry,
            },
          });
          socket.destroy();
        }
      );
      socket.on('error', (err) => resolve({ connected: false, error: err.message }));
      socket.on('timeout', () => {
        socket.destroy();
        resolve({ connected: false, error: 'Connection timed out' });
      });
    });
  });

  // ─── UDP send / receive ─────────────────────────────────────────────────────
  ipcMain.handle('raw:udp-send', async (_event, opts: {
    host: string;
    port: number;
    payload: string;
    format: 'text' | 'hex';
    waitMs?: number;   // ms to wait for a response (0 = fire-and-forget)
    listenPort?: number;
  }) => {
    return new Promise<{
      sent: boolean;
      bytesSent: number;
      response?: { payload: string; payloadHex: string; from: string; port: number; timestamp: string };
      error?: string;
    }>((resolve) => {
      let buf: Buffer;
      try {
        buf = opts.format === 'hex'
          ? Buffer.from(opts.payload.replace(/\s/g, ''), 'hex')
          : Buffer.from(opts.payload, 'utf8');
      } catch (e: any) {
        resolve({ sent: false, bytesSent: 0, error: `Invalid payload: ${e.message}` });
        return;
      }

      const client = dgram.createSocket('udp4');
      const waitMs = opts.waitMs ?? 1000;

      if (waitMs > 0) {
        const listenPort = opts.listenPort ?? 0; // 0 = random
        client.bind(listenPort, () => {
          const responseTimer = setTimeout(() => {
            client.close();
            resolve({ sent: true, bytesSent: buf.length });
          }, waitMs);

          client.once('message', (msg, rinfo) => {
            clearTimeout(responseTimer);
            client.close();
            resolve({
              sent: true,
              bytesSent: buf.length,
              response: {
                payload: msg.toString('utf8'),
                payloadHex: msg.toString('hex').match(/.{1,2}/g)?.join(' ') ?? '',
                from: rinfo.address,
                port: rinfo.port,
                timestamp: new Date().toISOString(),
              },
            });
          });

          client.send(buf, opts.port, opts.host, (err) => {
            if (err) {
              clearTimeout(responseTimer);
              client.close();
              resolve({ sent: false, bytesSent: 0, error: err.message });
            }
          });
        });
      } else {
        // Fire and forget
        client.send(buf, opts.port, opts.host, (err) => {
          client.close();
          if (err) resolve({ sent: false, bytesSent: 0, error: err.message });
          else resolve({ sent: true, bytesSent: buf.length });
        });
      }
    });
  });

  // ─── Raw TCP send / receive ──────────────────────────────────────────────────
  ipcMain.handle('raw:tcp-send', async (_event, opts: {
    host: string;
    port: number;
    payload: string;
    format: 'text' | 'hex';
    waitMs?: number;
    timeout?: number;
  }) => {
    return new Promise<{
      sent: boolean;
      bytesSent: number;
      response?: { payload: string; payloadHex: string; timestamp: string };
      error?: string;
    }>((resolve) => {
      let buf: Buffer;
      try {
        buf = opts.format === 'hex'
          ? Buffer.from(opts.payload.replace(/\s/g, ''), 'hex')
          : Buffer.from(opts.payload, 'utf8');
      } catch (e: any) {
        resolve({ sent: false, bytesSent: 0, error: `Invalid payload: ${e.message}` });
        return;
      }

      const socket = new net.Socket();
      const timeout = opts.timeout ?? 5000;
      const waitMs = opts.waitMs ?? 2000;
      const chunks: Buffer[] = [];

      socket.setTimeout(timeout);

      socket.connect(opts.port, opts.host, () => {
        socket.write(buf, (err) => {
          if (err) {
            socket.destroy();
            resolve({ sent: false, bytesSent: 0, error: err.message });
            return;
          }

          if (waitMs <= 0) {
            socket.destroy();
            resolve({ sent: true, bytesSent: buf.length });
            return;
          }

          const responseTimer = setTimeout(() => {
            socket.destroy();
            const resp = Buffer.concat(chunks);
            resolve({
              sent: true,
              bytesSent: buf.length,
              response: resp.length > 0 ? {
                payload: resp.toString('utf8'),
                payloadHex: resp.toString('hex').match(/.{1,2}/g)?.join(' ') ?? '',
                timestamp: new Date().toISOString(),
              } : undefined,
            });
          }, waitMs);

          socket.on('data', (d) => chunks.push(d));
          socket.on('close', () => clearTimeout(responseTimer));
        });
      });

      socket.on('error', (err) => {
        resolve({ sent: false, bytesSent: 0, error: err.message });
      });

      socket.on('timeout', () => {
        socket.destroy();
        resolve({ sent: false, bytesSent: 0, error: 'Connection timed out' });
      });
    });
  });
}
