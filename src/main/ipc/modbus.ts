import { IpcMain } from 'electron';
import ModbusRTU from 'modbus-serial';
import { v4 as uuidv4 } from 'uuid';

interface ModbusConnection {
  id: string;
  client: ModbusRTU;
  config: ModbusConfig;
  connected: boolean;
}

interface ModbusConfig {
  type: 'tcp' | 'rtu';
  host?: string;
  port?: number;
  serialPort?: string;
  baudRate?: number;
  slaveId: number;
}

const connections = new Map<string, ModbusConnection>();

export function setupModbusHandlers(ipcMain: IpcMain) {
  // Connect to Modbus device
  ipcMain.handle('modbus:connect', async (_, config: ModbusConfig): Promise<{ connectionId: string }> => {
    const client = new ModbusRTU();
    const connectionId = uuidv4();

    try {
      if (config.type === 'tcp') {
        await client.connectTCP(config.host!, { port: config.port || 502 });
      } else {
        await client.connectRTUBuffered(config.serialPort!, {
          baudRate: config.baudRate || 9600,
        });
      }

      client.setID(config.slaveId);
      client.setTimeout(5000);

      connections.set(connectionId, {
        id: connectionId,
        client,
        config,
        connected: true,
      });

      return { connectionId };
    } catch (error) {
      throw new Error(`Failed to connect: ${error}`);
    }
  });

  // Disconnect
  ipcMain.handle('modbus:disconnect', async (_, connectionId: string): Promise<void> => {
    const conn = connections.get(connectionId);
    if (conn) {
      conn.client.close(() => {});
      connections.delete(connectionId);
    }
  });

  // Read Coils (FC01)
  ipcMain.handle('modbus:read-coils', async (_, connectionId: string, address: number, count: number) => {
    const conn = getConnection(connectionId);
    const result = await conn.client.readCoils(address, count);
    return {
      data: result.data,
      buffer: Array.from(result.buffer),
    };
  });

  // Read Discrete Inputs (FC02)
  ipcMain.handle('modbus:read-discrete-inputs', async (_, connectionId: string, address: number, count: number) => {
    const conn = getConnection(connectionId);
    const result = await conn.client.readDiscreteInputs(address, count);
    return {
      data: result.data,
      buffer: Array.from(result.buffer),
    };
  });

  // Read Holding Registers (FC03)
  ipcMain.handle('modbus:read-holding-registers', async (_, connectionId: string, address: number, count: number) => {
    const conn = getConnection(connectionId);
    const result = await conn.client.readHoldingRegisters(address, count);
    return {
      data: result.data,
      buffer: Array.from(result.buffer),
    };
  });

  // Read Input Registers (FC04)
  ipcMain.handle('modbus:read-input-registers', async (_, connectionId: string, address: number, count: number) => {
    const conn = getConnection(connectionId);
    const result = await conn.client.readInputRegisters(address, count);
    return {
      data: result.data,
      buffer: Array.from(result.buffer),
    };
  });

  // Write Single Coil (FC05)
  ipcMain.handle('modbus:write-single-coil', async (_, connectionId: string, address: number, value: boolean) => {
    const conn = getConnection(connectionId);
    await conn.client.writeCoil(address, value);
    return { success: true };
  });

  // Write Single Register (FC06)
  ipcMain.handle('modbus:write-single-register', async (_, connectionId: string, address: number, value: number) => {
    const conn = getConnection(connectionId);
    await conn.client.writeRegister(address, value);
    return { success: true };
  });

  // Write Multiple Coils (FC15)
  ipcMain.handle('modbus:write-multiple-coils', async (_, connectionId: string, address: number, values: boolean[]) => {
    const conn = getConnection(connectionId);
    await conn.client.writeCoils(address, values);
    return { success: true };
  });

  // Write Multiple Registers (FC16)
  ipcMain.handle('modbus:write-multiple-registers', async (_, connectionId: string, address: number, values: number[]) => {
    const conn = getConnection(connectionId);
    await conn.client.writeRegisters(address, values);
    return { success: true };
  });

  // Scan for Modbus slaves
  ipcMain.handle('modbus:scan-slaves', async (event, config: ModbusScanConfig) => {
    const results: { slaveId: number; responding: boolean; deviceInfo?: any }[] = [];
    const client = new ModbusRTU();

    try {
      if (config.type === 'tcp') {
        await client.connectTCP(config.host!, { port: config.port || 502 });
      } else {
        await client.connectRTUBuffered(config.serialPort!, {
          baudRate: config.baudRate || 9600,
        });
      }

      client.setTimeout(500); // Short timeout for scanning

      for (let slaveId = config.startAddress; slaveId <= config.endAddress; slaveId++) {
        client.setID(slaveId);
        
        try {
          // Try to read a holding register to detect response
          await client.readHoldingRegisters(0, 1);
          results.push({ slaveId, responding: true });
          event.sender.send('modbus:scan-progress', { slaveId, found: true });
        } catch {
          results.push({ slaveId, responding: false });
        }
      }

      client.close(() => {});
    } catch (error) {
      throw new Error(`Scan failed: ${error}`);
    }

    return results;
  });
}

function getConnection(connectionId: string): ModbusConnection {
  const conn = connections.get(connectionId);
  if (!conn) {
    throw new Error('Connection not found');
  }
  if (!conn.connected) {
    throw new Error('Not connected');
  }
  return conn;
}

interface ModbusScanConfig {
  type: 'tcp' | 'rtu';
  host?: string;
  port?: number;
  serialPort?: string;
  baudRate?: number;
  startAddress: number;
  endAddress: number;
}
