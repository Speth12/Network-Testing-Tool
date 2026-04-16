import { app, BrowserWindow, ipcMain } from 'electron';
import path from 'path';
import { setupNetworkHandlers } from './ipc/network';
import { setupModbusHandlers } from './ipc/modbus';
import { setupOpcuaHandlers } from './ipc/opcua';
import { setupDatabaseHandlers } from './ipc/database';
import { setupRestHandlers } from './ipc/rest';
import { setupModbusSimulatorHandlers } from './ipc/modbus-simulator';
import { setupMqttHandlers } from './ipc/mqtt';
import { setupGrpcHandlers } from './ipc/grpc';
import { setupRawProtocolHandlers } from './ipc/rawprotocol';

const isDev = process.env.NODE_ENV === 'development';

let mainWindow: BrowserWindow | null = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1024,
    minHeight: 768,
    title: 'Industrial Network ToolSuite',
    backgroundColor: '#1a1a1a',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
    },
  });

  // Load the app
  if (isDev) {
    mainWindow.loadURL('http://localhost:5173');
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// Initialize IPC handlers
function setupIpcHandlers() {
  setupNetworkHandlers(ipcMain);
  setupModbusHandlers(ipcMain);
  setupOpcuaHandlers(ipcMain);
  setupDatabaseHandlers(ipcMain);
  setupRestHandlers(ipcMain);
  setupModbusSimulatorHandlers(ipcMain);
  setupMqttHandlers(ipcMain);
  setupGrpcHandlers(ipcMain);
  setupRawProtocolHandlers(ipcMain);
}

app.whenReady().then(() => {
  setupIpcHandlers();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
  console.error('Uncaught exception:', error);
});
