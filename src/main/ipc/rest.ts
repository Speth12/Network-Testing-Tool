import { IpcMain } from 'electron';
import axios, { AxiosRequestConfig, Method } from 'axios';
import { v4 as uuidv4 } from 'uuid';
import https from 'https';

interface RestRequest {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  url: string;
  headers?: Record<string, string>;
  body?: any;
  skipTls?: boolean;
  auth?: {
    type: 'none' | 'basic' | 'bearer' | 'apikey';
    username?: string;
    password?: string;
    token?: string;
    key?: string;
    value?: string;
    addTo?: 'header' | 'query';
  };
  timeout?: number;
}

const activeRequests = new Map<string, AbortController>();

export function setupRestHandlers(ipcMain: IpcMain) {
  // Send REST request
  ipcMain.handle('rest:send', async (_, request: RestRequest) => {
    const requestId = uuidv4();
    const controller = new AbortController();
    activeRequests.set(requestId, controller);

    try {
      const config: AxiosRequestConfig = {
        method: request.method.toLowerCase() as Method,
        url: request.url,
        headers: { ...request.headers },
        timeout: request.timeout || 30000,
        signal: controller.signal,
        validateStatus: () => true, // Don't throw on any status
        httpsAgent: new https.Agent({ rejectUnauthorized: !request.skipTls }),
      };

      // Handle body
      if (request.body && ['POST', 'PUT', 'PATCH'].includes(request.method)) {
        config.data = request.body;
      }

      // Handle authentication
      if (request.auth) {
        switch (request.auth.type) {
          case 'basic':
            if (request.auth.username && request.auth.password) {
              config.auth = {
                username: request.auth.username,
                password: request.auth.password,
              };
            }
            break;

          case 'bearer':
            if (request.auth.token) {
              config.headers = config.headers || {};
              config.headers['Authorization'] = `Bearer ${request.auth.token}`;
            }
            break;

          case 'apikey':
            if (request.auth.key && request.auth.value) {
              if (request.auth.addTo === 'query') {
                const url = new URL(request.url);
                url.searchParams.set(request.auth.key, request.auth.value);
                config.url = url.toString();
              } else {
                config.headers = config.headers || {};
                config.headers[request.auth.key] = request.auth.value;
              }
            }
            break;
        }
      }

      const response = await axios(config);

      return {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers as Record<string, string>,
        data: response.data,
      };
    } catch (error: any) {
      if (axios.isCancel(error)) {
        throw new Error('Request cancelled');
      }
      throw new Error(error.message || 'Request failed');
    } finally {
      activeRequests.delete(requestId);
    }
  });

  // Cancel request
  ipcMain.handle('rest:cancel', async (_, requestId: string) => {
    const controller = activeRequests.get(requestId);
    if (controller) {
      controller.abort();
      activeRequests.delete(requestId);
      return { cancelled: true };
    }
    return { cancelled: false };
  });
}
