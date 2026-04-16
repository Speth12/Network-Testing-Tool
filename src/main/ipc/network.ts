import { IpcMain } from 'electron';
import { networkInterfaces } from 'os';
import { exec } from 'child_process';
import { promisify } from 'util';
import * as net from 'net';
import * as dgram from 'dgram';

const execAsync = promisify(exec);

interface NetworkInterface {
  name: string;
  address: string;
  netmask: string;
  mac: string;
  family: string;
}

interface ScanResult {
  ip: string;
  mac?: string;
  hostname?: string;
  manufacturer?: string;
  responseTime?: number;
}

export function setupNetworkHandlers(ipcMain: IpcMain) {
  // Get all network interfaces
  ipcMain.handle('network:get-interfaces', async (): Promise<NetworkInterface[]> => {
    const interfaces = networkInterfaces();
    const result: NetworkInterface[] = [];

    for (const [name, addrs] of Object.entries(interfaces)) {
      if (!addrs) continue;
      for (const addr of addrs) {
        if (addr.family === 'IPv4' && !addr.internal) {
          result.push({
            name,
            address: addr.address,
            netmask: addr.netmask,
            mac: addr.mac,
            family: addr.family,
          });
        }
      }
    }
    return result;
  });

  // Scan subnet using ARP
  ipcMain.handle('network:scan-subnet', async (event, subnet: string): Promise<ScanResult[]> => {
    const results: ScanResult[] = [];
    
    // Parse subnet (e.g., "192.168.1.0/24")
    const [baseIp, cidr] = subnet.split('/');
    const parts = baseIp.split('.').map(Number);
    const hostBits = 32 - parseInt(cidr || '24');
    const numHosts = Math.pow(2, hostBits) - 2;

    // For now, use ping + ARP table approach (cross-platform)
    // TODO: Implement raw ARP scanning with native module for better performance
    const scanPromises: Promise<ScanResult | null>[] = [];

    for (let i = 1; i <= Math.min(numHosts, 254); i++) {
      const ip = `${parts[0]}.${parts[1]}.${parts[2]}.${i}`;
      scanPromises.push(scanHost(ip, event));
    }

    const scanResults = await Promise.allSettled(scanPromises);
    
    for (const result of scanResults) {
      if (result.status === 'fulfilled' && result.value) {
        results.push(result.value);
      }
    }

    return results;
  });

  // Ping a single host
  ipcMain.handle('network:ping', async (_, host: string): Promise<{ alive: boolean; time?: number }> => {
    try {
      const start = Date.now();
      const pingCmd = process.platform === 'win32' 
        ? `ping -n 1 -w 1000 ${host}`
        : `ping -c 1 -W 1 ${host}`;
      
      await execAsync(pingCmd);
      return { alive: true, time: Date.now() - start };
    } catch {
      return { alive: false };
    }
  });

  // Port scan
  ipcMain.handle('network:port-scan', async (_, host: string, ports: number[]): Promise<{ port: number; open: boolean; service?: string }[]> => {
    const results: { port: number; open: boolean; service?: string }[] = [];
    
    const scanPromises = ports.map(port => scanPort(host, port));
    const portResults = await Promise.allSettled(scanPromises);

    for (let i = 0; i < ports.length; i++) {
      const result = portResults[i];
      if (result.status === 'fulfilled') {
        results.push({
          port: ports[i],
          open: result.value,
          service: getServiceName(ports[i]),
        });
      } else {
        results.push({ port: ports[i], open: false });
      }
    }

    return results;
  });
}

async function scanHost(ip: string, event: Electron.IpcMainInvokeEvent): Promise<ScanResult | null> {
  try {
    const pingCmd = process.platform === 'win32'
      ? `ping -n 1 -w 500 ${ip}`
      : `ping -c 1 -W 1 ${ip}`;
    
    const start = Date.now();
    await execAsync(pingCmd);
    const responseTime = Date.now() - start;

    // Try to get MAC from ARP table
    let mac: string | undefined;
    let hostname: string | undefined;

    try {
      const arpCmd = process.platform === 'win32'
        ? `arp -a ${ip}`
        : `arp -n ${ip}`;
      const { stdout } = await execAsync(arpCmd);
      const macMatch = stdout.match(/([0-9a-fA-F]{2}[:-]){5}[0-9a-fA-F]{2}/);
      if (macMatch) {
        mac = macMatch[0].toUpperCase().replace(/-/g, ':');
      }
    } catch {}

    // Progress update
    event.sender.send('network:scan-progress', { ip, status: 'found' });

    return {
      ip,
      mac,
      hostname,
      manufacturer: mac ? lookupManufacturer(mac) : undefined,
      responseTime,
    };
  } catch {
    return null;
  }
}

function scanPort(host: string, port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    socket.setTimeout(2000);

    socket.on('connect', () => {
      socket.destroy();
      resolve(true);
    });

    socket.on('timeout', () => {
      socket.destroy();
      resolve(false);
    });

    socket.on('error', () => {
      socket.destroy();
      resolve(false);
    });

    socket.connect(port, host);
  });
}

// Basic OUI lookup - in production, load from IEEE database
function lookupManufacturer(mac: string): string | undefined {
  const oui = mac.substring(0, 8).toUpperCase();
  const ouiDatabase: Record<string, string> = {
    '00:1A:2B': 'Siemens',
    '00:0E:8C': 'Siemens',
    '00:30:DE': 'Wago',
    '00:80:63': 'Hirschmann',
    '00:06:98': 'Phoenix Contact',
    '00:A0:45': 'Phoenix Contact',
    'B8:27:EB': 'Raspberry Pi',
    'DC:A6:32': 'Raspberry Pi',
    '00:1B:1B': 'Beckhoff',
    '00:01:05': 'Beckhoff',
    '00:0D:3A': 'Microsoft',
    // Add more as needed
  };
  return ouiDatabase[oui];
}

function getServiceName(port: number): string | undefined {
  const services: Record<number, string> = {
    20: 'FTP Data',
    21: 'FTP',
    22: 'SSH',
    23: 'Telnet',
    25: 'SMTP',
    53: 'DNS',
    80: 'HTTP',
    102: 'ISO-TSAP (S7)',
    443: 'HTTPS',
    502: 'Modbus TCP',
    4840: 'OPC UA',
    48898: 'PROFINET',
    34962: 'PROFINET RT',
    34963: 'PROFINET RT',
    34964: 'PROFINET RT',
  };
  return services[port];
}
