import { IpcMain } from 'electron';
import * as net from 'net';
import { v4 as uuidv4 } from 'uuid';

interface SimulatorConfig {
  type: 'tcp' | 'rtu';
  port?: number;
  serialPort?: string;
  slaveId: number;
  coils?: Record<number, boolean>;
  discreteInputs?: Record<number, boolean>;
  holdingRegisters?: Record<number, number>;
  inputRegisters?: Record<number, number>;
}

interface SimulatorInstance {
  id: string;
  config: SimulatorConfig;
  server: net.Server | null;
  coils: boolean[];
  discreteInputs: boolean[];
  holdingRegisters: number[];
  inputRegisters: number[];
  connectionCount: number;
}

const simulators = new Map<string, SimulatorInstance>();

// Modbus function codes
const FC_READ_COILS = 0x01;
const FC_READ_DISCRETE_INPUTS = 0x02;
const FC_READ_HOLDING_REGISTERS = 0x03;
const FC_READ_INPUT_REGISTERS = 0x04;
const FC_WRITE_SINGLE_COIL = 0x05;
const FC_WRITE_SINGLE_REGISTER = 0x06;
const FC_WRITE_MULTIPLE_COILS = 0x0F;
const FC_WRITE_MULTIPLE_REGISTERS = 0x10;

function createSimulatorData(config: SimulatorConfig): Omit<SimulatorInstance, 'id' | 'config' | 'server' | 'connectionCount'> {
  const coils = new Array(65536).fill(false);
  const discreteInputs = new Array(65536).fill(false);
  const holdingRegisters = new Array(65536).fill(0);
  const inputRegisters = new Array(65536).fill(0);

  if (config.coils) {
    for (const [addr, val] of Object.entries(config.coils)) {
      coils[Number(addr)] = val;
    }
  }
  if (config.discreteInputs) {
    for (const [addr, val] of Object.entries(config.discreteInputs)) {
      discreteInputs[Number(addr)] = val;
    }
  }
  if (config.holdingRegisters) {
    for (const [addr, val] of Object.entries(config.holdingRegisters)) {
      holdingRegisters[Number(addr)] = val;
    }
  }
  if (config.inputRegisters) {
    for (const [addr, val] of Object.entries(config.inputRegisters)) {
      inputRegisters[Number(addr)] = val;
    }
  }

  return { coils, discreteInputs, holdingRegisters, inputRegisters };
}

function handleModbusTcpRequest(sim: SimulatorInstance, data: Buffer): Buffer | null {
  // Modbus TCP frame: MBAP header (6 bytes) + PDU
  if (data.length < 8) return null;

  const transactionId = data.readUInt16BE(0);
  const protocolId = data.readUInt16BE(2); // should be 0
  // const length = data.readUInt16BE(4);
  const unitId = data.readUInt8(6);
  const functionCode = data.readUInt8(7);

  if (protocolId !== 0) return null;

  // Only respond to our slave ID (or broadcast 0)
  if (unitId !== sim.config.slaveId && unitId !== 0) return null;

  let pduResponse: Buffer;

  try {
    switch (functionCode) {
      case FC_READ_COILS: {
        const startAddr = data.readUInt16BE(8);
        const quantity = data.readUInt16BE(10);
        const byteCount = Math.ceil(quantity / 8);
        const coilData = Buffer.alloc(byteCount, 0);
        for (let i = 0; i < quantity; i++) {
          if (sim.coils[startAddr + i]) {
            coilData[Math.floor(i / 8)] |= (1 << (i % 8));
          }
        }
        pduResponse = Buffer.alloc(2 + byteCount);
        pduResponse.writeUInt8(FC_READ_COILS, 0);
        pduResponse.writeUInt8(byteCount, 1);
        coilData.copy(pduResponse, 2);
        break;
      }

      case FC_READ_DISCRETE_INPUTS: {
        const startAddr = data.readUInt16BE(8);
        const quantity = data.readUInt16BE(10);
        const byteCount = Math.ceil(quantity / 8);
        const inputData = Buffer.alloc(byteCount, 0);
        for (let i = 0; i < quantity; i++) {
          if (sim.discreteInputs[startAddr + i]) {
            inputData[Math.floor(i / 8)] |= (1 << (i % 8));
          }
        }
        pduResponse = Buffer.alloc(2 + byteCount);
        pduResponse.writeUInt8(FC_READ_DISCRETE_INPUTS, 0);
        pduResponse.writeUInt8(byteCount, 1);
        inputData.copy(pduResponse, 2);
        break;
      }

      case FC_READ_HOLDING_REGISTERS: {
        const startAddr = data.readUInt16BE(8);
        const quantity = data.readUInt16BE(10);
        const byteCount = quantity * 2;
        pduResponse = Buffer.alloc(2 + byteCount);
        pduResponse.writeUInt8(FC_READ_HOLDING_REGISTERS, 0);
        pduResponse.writeUInt8(byteCount, 1);
        for (let i = 0; i < quantity; i++) {
          pduResponse.writeUInt16BE(sim.holdingRegisters[startAddr + i] & 0xFFFF, 2 + i * 2);
        }
        break;
      }

      case FC_READ_INPUT_REGISTERS: {
        const startAddr = data.readUInt16BE(8);
        const quantity = data.readUInt16BE(10);
        const byteCount = quantity * 2;
        pduResponse = Buffer.alloc(2 + byteCount);
        pduResponse.writeUInt8(FC_READ_INPUT_REGISTERS, 0);
        pduResponse.writeUInt8(byteCount, 1);
        for (let i = 0; i < quantity; i++) {
          pduResponse.writeUInt16BE(sim.inputRegisters[startAddr + i] & 0xFFFF, 2 + i * 2);
        }
        break;
      }

      case FC_WRITE_SINGLE_COIL: {
        const addr = data.readUInt16BE(8);
        const value = data.readUInt16BE(10); // 0xFF00 = ON, 0x0000 = OFF
        sim.coils[addr] = value === 0xFF00;
        pduResponse = data.slice(7, 13); // Echo request PDU
        break;
      }

      case FC_WRITE_SINGLE_REGISTER: {
        const addr = data.readUInt16BE(8);
        const value = data.readUInt16BE(10);
        sim.holdingRegisters[addr] = value;
        pduResponse = data.slice(7, 13); // Echo request PDU
        break;
      }

      case FC_WRITE_MULTIPLE_COILS: {
        const startAddr = data.readUInt16BE(8);
        const quantity = data.readUInt16BE(10);
        const byteCount = data.readUInt8(12);
        for (let i = 0; i < quantity; i++) {
          const byteIdx = Math.floor(i / 8);
          const bitIdx = i % 8;
          if (byteIdx < byteCount) {
            sim.coils[startAddr + i] = !!(data[13 + byteIdx] & (1 << bitIdx));
          }
        }
        pduResponse = Buffer.alloc(5);
        pduResponse.writeUInt8(FC_WRITE_MULTIPLE_COILS, 0);
        pduResponse.writeUInt16BE(startAddr, 1);
        pduResponse.writeUInt16BE(quantity, 3);
        break;
      }

      case FC_WRITE_MULTIPLE_REGISTERS: {
        const startAddr = data.readUInt16BE(8);
        const quantity = data.readUInt16BE(10);
        for (let i = 0; i < quantity; i++) {
          sim.holdingRegisters[startAddr + i] = data.readUInt16BE(13 + i * 2);
        }
        pduResponse = Buffer.alloc(5);
        pduResponse.writeUInt8(FC_WRITE_MULTIPLE_REGISTERS, 0);
        pduResponse.writeUInt16BE(startAddr, 1);
        pduResponse.writeUInt16BE(quantity, 3);
        break;
      }

      default: {
        // Exception response: function code | 0x80, exception code 0x01 (illegal function)
        pduResponse = Buffer.alloc(2);
        pduResponse.writeUInt8(functionCode | 0x80, 0);
        pduResponse.writeUInt8(0x01, 1);
        break;
      }
    }
  } catch {
    // Exception response: exception code 0x04 (server device failure)
    pduResponse = Buffer.alloc(2);
    pduResponse.writeUInt8(functionCode | 0x80, 0);
    pduResponse.writeUInt8(0x04, 1);
  }

  // Build MBAP response header
  const response = Buffer.alloc(6 + pduResponse.length);
  response.writeUInt16BE(transactionId, 0);
  response.writeUInt16BE(0, 2); // Protocol ID
  response.writeUInt16BE(1 + pduResponse.length, 4); // Length = unit ID (1) + PDU
  response.writeUInt8(unitId, 6);
  pduResponse.copy(response, 7);

  return response;
}

function startTcpServer(sim: SimulatorInstance): Promise<void> {
  return new Promise((resolve, reject) => {
    const server = net.createServer((socket) => {
      sim.connectionCount++;
      let buffer = Buffer.alloc(0);

      socket.on('data', (chunk) => {
        buffer = Buffer.concat([buffer, chunk]);

        // Process complete Modbus TCP frames
        while (buffer.length >= 6) {
          const frameLength = buffer.readUInt16BE(4) + 6; // MBAP length field + 6 header bytes
          if (buffer.length < frameLength) break;

          const frame = buffer.slice(0, frameLength);
          buffer = buffer.slice(frameLength);

          const response = handleModbusTcpRequest(sim, frame);
          if (response && !socket.destroyed) {
            socket.write(response);
          }
        }
      });

      socket.on('close', () => {
        sim.connectionCount = Math.max(0, sim.connectionCount - 1);
      });

      socket.on('error', () => {
        // Connection error, socket will close
      });
    });

    server.on('error', (err) => {
      reject(err);
    });

    const port = sim.config.port || 502;
    server.listen(port, '0.0.0.0', () => {
      sim.server = server;
      resolve();
    });
  });
}

export function setupModbusSimulatorHandlers(ipcMain: IpcMain) {
  // Start simulator
  ipcMain.handle('modbus-sim:start', async (_, config: SimulatorConfig): Promise<{ simulatorId: string; port: number }> => {
    const simulatorId = uuidv4();
    const simData = createSimulatorData(config);

    const sim: SimulatorInstance = {
      id: simulatorId,
      config,
      server: null,
      connectionCount: 0,
      ...simData,
    };

    if (config.type === 'tcp') {
      await startTcpServer(sim);
    } else {
      throw new Error('RTU simulation is not supported. Use TCP mode.');
    }

    simulators.set(simulatorId, sim);
    return { simulatorId, port: config.port || 502 };
  });

  // Stop simulator
  ipcMain.handle('modbus-sim:stop', async (_, simulatorId: string): Promise<void> => {
    const sim = simulators.get(simulatorId);
    if (!sim) return;

    await new Promise<void>((resolve) => {
      if (sim.server) {
        sim.server.close(() => resolve());
      } else {
        resolve();
      }
    });

    simulators.delete(simulatorId);
  });

  // Set a register/coil value
  ipcMain.handle('modbus-sim:set-value', async (_, simulatorId: string, type: string, address: number, value: number): Promise<void> => {
    const sim = simulators.get(simulatorId);
    if (!sim) throw new Error('Simulator not found');

    switch (type) {
      case 'coil':
        sim.coils[address] = value !== 0;
        break;
      case 'discrete':
        sim.discreteInputs[address] = value !== 0;
        break;
      case 'holding':
        sim.holdingRegisters[address] = value & 0xFFFF;
        break;
      case 'input':
        sim.inputRegisters[address] = value & 0xFFFF;
        break;
      default:
        throw new Error(`Unknown register type: ${type}`);
    }
  });

  // Get simulator status
  ipcMain.handle('modbus-sim:get-status', async (_, simulatorId: string) => {
    const sim = simulators.get(simulatorId);
    if (!sim) throw new Error('Simulator not found');

    return {
      running: sim.server !== null,
      port: sim.config.port || 502,
      slaveId: sim.config.slaveId,
      connectionCount: sim.connectionCount,
      // Return first 20 values of each register type for display
      coils: sim.coils.slice(0, 20).map((v, i) => ({ address: i, value: v })),
      discreteInputs: sim.discreteInputs.slice(0, 20).map((v, i) => ({ address: i, value: v })),
      holdingRegisters: sim.holdingRegisters.slice(0, 20).map((v, i) => ({ address: i, value: v })),
      inputRegisters: sim.inputRegisters.slice(0, 20).map((v, i) => ({ address: i, value: v })),
    };
  });
}
