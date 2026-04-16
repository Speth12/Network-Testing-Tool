import { IpcMain, BrowserWindow } from 'electron';
import mqtt, { MqttClient, IClientOptions } from 'mqtt';
import { v4 as uuidv4 } from 'uuid';

interface MqttConnection {
  client: MqttClient;
  topics: Map<string, { qos: number }>;
  connected: boolean;
}

const connections = new Map<string, MqttConnection>();

function getMainWindow(): BrowserWindow | null {
  return BrowserWindow.getAllWindows()[0] || null;
}

// Detect if payload looks like Sparkplug B (binary protobuf)
function detectSparkplug(topic: string): { isSparkplug: boolean; msgType?: string; groupId?: string; nodeId?: string; deviceId?: string } {
  const match = topic.match(/^sp[AB]v1\.0\/([^/]+)\/([^/]+)\/([^/]+)(?:\/([^/]+))?$/);
  if (!match) return { isSparkplug: false };
  return {
    isSparkplug: true,
    groupId: match[1],
    msgType: match[2], // NBIRTH, NDATA, DBIRTH, DDATA, NDEATH, DDEATH, DCMD, NCMD
    nodeId: match[3],
    deviceId: match[4],
  };
}

export function setupMqttHandlers(ipcMain: IpcMain) {
  ipcMain.handle('mqtt:connect', async (_event, config: {
    host: string;
    port: number;
    clientId?: string;
    username?: string;
    password?: string;
    ssl: boolean;
    rejectUnauthorized?: boolean;
    keepalive?: number;
    version?: 3 | 4 | 5;
  }) => {
    const connectionId = uuidv4();
    const protocol = config.ssl ? 'mqtts' : 'mqtt';
    const port = config.port || (config.ssl ? 8883 : 1883);
    const url = `${protocol}://${config.host}:${port}`;

    const options: IClientOptions = {
      clientId: config.clientId || `ToolSuite_${Math.random().toString(16).slice(2, 8)}`,
      clean: true,
      connectTimeout: 10000,
      reconnectPeriod: 0,
      keepalive: config.keepalive || 60,
      protocolVersion: config.version || 4,
    };

    if (config.username) options.username = config.username;
    if (config.password) options.password = config.password as any;
    if (config.ssl) {
      options.rejectUnauthorized = config.rejectUnauthorized !== false;
    }

    return new Promise<{ connectionId: string; sessionPresent: boolean }>((resolve, reject) => {
      const client = mqtt.connect(url, options);
      let resolved = false;

      const timeout = setTimeout(() => {
        if (!resolved) {
          resolved = true;
          client.end(true);
          reject(new Error('Connection timeout after 10s'));
        }
      }, 12000);

      client.on('connect', (connack) => {
        if (resolved) return;
        resolved = true;
        clearTimeout(timeout);

        connections.set(connectionId, { client, topics: new Map(), connected: true });

        client.on('message', (topic, payload, packet) => {
          const win = getMainWindow();
          if (!win) return;

          const sparkplug = detectSparkplug(topic);
          let payloadStr = '';
          let isJson = false;
          let parsedJson: any = null;

          try {
            payloadStr = payload.toString('utf8');
            parsedJson = JSON.parse(payloadStr);
            isJson = true;
          } catch {
            // Not valid UTF-8 JSON — show as hex
            payloadStr = Buffer.from(payload).toString('hex').match(/.{1,2}/g)?.join(' ') ?? '';
          }

          win.webContents.send('mqtt:message', {
            connectionId,
            topic,
            payload: payloadStr,
            payloadBase64: Buffer.from(payload).toString('base64'),
            payloadBytes: payload.length,
            isJson,
            parsedJson,
            ...sparkplug,
            qos: packet.qos,
            retain: packet.retain,
            timestamp: new Date().toISOString(),
          });
        });

        client.on('close', () => {
          const conn = connections.get(connectionId);
          if (conn) conn.connected = false;
          getMainWindow()?.webContents.send('mqtt:disconnected', { connectionId });
        });

        client.on('error', (err) => {
          getMainWindow()?.webContents.send('mqtt:error', { connectionId, error: err.message });
        });

        resolve({ connectionId, sessionPresent: !!(connack as any).sessionPresent });
      });

      client.on('error', (err) => {
        if (resolved) return;
        resolved = true;
        clearTimeout(timeout);
        client.end(true);
        reject(new Error(err.message));
      });
    });
  });

  ipcMain.handle('mqtt:disconnect', async (_event, connectionId: string) => {
    const conn = connections.get(connectionId);
    if (conn) {
      conn.client.end(true);
      connections.delete(connectionId);
    }
    return { success: true };
  });

  ipcMain.handle('mqtt:subscribe', async (_event, connectionId: string, topic: string, qos: 0 | 1 | 2 = 0) => {
    const conn = connections.get(connectionId);
    if (!conn) throw new Error('Not connected');

    return new Promise<{ success: boolean; topic: string }>((resolve, reject) => {
      conn.client.subscribe(topic, { qos }, (err) => {
        if (err) reject(new Error(err.message));
        else {
          conn.topics.set(topic, { qos });
          resolve({ success: true, topic });
        }
      });
    });
  });

  ipcMain.handle('mqtt:unsubscribe', async (_event, connectionId: string, topic: string) => {
    const conn = connections.get(connectionId);
    if (!conn) throw new Error('Not connected');

    return new Promise<{ success: boolean }>((resolve, reject) => {
      conn.client.unsubscribe(topic, (err?: Error) => {
        if (err) reject(new Error(err.message));
        else {
          conn.topics.delete(topic);
          resolve({ success: true });
        }
      });
    });
  });

  ipcMain.handle('mqtt:publish', async (_event, connectionId: string, topic: string, payload: string, options: {
    qos?: 0 | 1 | 2;
    retain?: boolean;
    format?: 'text' | 'json' | 'hex';
  } = {}) => {
    const conn = connections.get(connectionId);
    if (!conn) throw new Error('Not connected');

    let buf: Buffer;
    if (options.format === 'hex') {
      buf = Buffer.from(payload.replace(/\s/g, ''), 'hex');
    } else {
      buf = Buffer.from(payload, 'utf8');
    }

    return new Promise<{ success: boolean }>((resolve, reject) => {
      conn.client.publish(topic, buf, {
        qos: options.qos ?? 0,
        retain: options.retain ?? false,
      }, (err?: Error) => {
        if (err) reject(new Error(err.message));
        else resolve({ success: true });
      });
    });
  });

  ipcMain.handle('mqtt:get-subscriptions', async (_event, connectionId: string) => {
    const conn = connections.get(connectionId);
    if (!conn) return [];
    return Array.from(conn.topics.entries()).map(([topic, opts]) => ({ topic, ...opts }));
  });
}
