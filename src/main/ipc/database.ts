import { IpcMain } from 'electron';
import Database from 'better-sqlite3';
import { app } from 'electron';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';

let db: Database.Database;

function initDatabase() {
  const dbPath = path.join(app.getPath('userData'), 'toolsuite.db');
  db = new Database(dbPath);

  // Create tables
  db.exec(`
    CREATE TABLE IF NOT EXISTS devices (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      type TEXT,
      ip_address TEXT,
      mac_address TEXT,
      manufacturer TEXT,
      model TEXT,
      protocol TEXT,
      last_seen TEXT,
      metadata TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT,
      data TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS scan_history (
      id TEXT PRIMARY KEY,
      scan_type TEXT NOT NULL,
      target TEXT,
      results TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_devices_ip ON devices(ip_address);
    CREATE INDEX IF NOT EXISTS idx_devices_mac ON devices(mac_address);
    CREATE INDEX IF NOT EXISTS idx_devices_type ON devices(type);
  `);
}

export function setupDatabaseHandlers(ipcMain: IpcMain) {
  // Initialize database when handlers are set up
  initDatabase();

  // Save device
  ipcMain.handle('db:save-device', async (_, device: Device) => {
    const id = device.id || uuidv4();
    const now = new Date().toISOString();

    const stmt = db.prepare(`
      INSERT INTO devices (id, name, type, ip_address, mac_address, manufacturer, model, protocol, last_seen, metadata, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        type = excluded.type,
        ip_address = excluded.ip_address,
        mac_address = excluded.mac_address,
        manufacturer = excluded.manufacturer,
        model = excluded.model,
        protocol = excluded.protocol,
        last_seen = excluded.last_seen,
        metadata = excluded.metadata,
        updated_at = excluded.updated_at
    `);

    stmt.run(
      id,
      device.name,
      device.type || null,
      device.ipAddress || null,
      device.macAddress || null,
      device.manufacturer || null,
      device.model || null,
      device.protocol || null,
      device.lastSeen?.toISOString() || null,
      device.metadata ? JSON.stringify(device.metadata) : null,
      now
    );

    return { id };
  });

  // Get devices
  ipcMain.handle('db:get-devices', async (_, filter?: DeviceFilter) => {
    let query = 'SELECT * FROM devices WHERE 1=1';
    const params: any[] = [];

    if (filter?.type) {
      query += ' AND type = ?';
      params.push(filter.type);
    }
    if (filter?.protocol) {
      query += ' AND protocol = ?';
      params.push(filter.protocol);
    }
    if (filter?.subnet) {
      query += ' AND ip_address LIKE ?';
      params.push(`${filter.subnet}%`);
    }

    query += ' ORDER BY last_seen DESC';

    const rows = db.prepare(query).all(...params);
    
    return rows.map((row: any) => ({
      id: row.id,
      name: row.name,
      type: row.type,
      ipAddress: row.ip_address,
      macAddress: row.mac_address,
      manufacturer: row.manufacturer,
      model: row.model,
      protocol: row.protocol,
      lastSeen: row.last_seen ? new Date(row.last_seen) : undefined,
      metadata: row.metadata ? JSON.parse(row.metadata) : undefined,
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at),
    }));
  });

  // Delete device
  ipcMain.handle('db:delete-device', async (_, deviceId: string) => {
    db.prepare('DELETE FROM devices WHERE id = ?').run(deviceId);
    return { success: true };
  });

  // Save project
  ipcMain.handle('db:save-project', async (_, project: Project) => {
    const id = project.id || uuidv4();
    const now = new Date().toISOString();

    const stmt = db.prepare(`
      INSERT INTO projects (id, name, description, data, updated_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        description = excluded.description,
        data = excluded.data,
        updated_at = excluded.updated_at
    `);

    stmt.run(
      id,
      project.name,
      project.description || null,
      JSON.stringify({
        devices: project.devices,
        modbusConfigs: project.modbusConfigs,
        opcuaConfigs: project.opcuaConfigs,
        restCollections: project.restCollections,
      }),
      now
    );

    return { id };
  });

  // Load project
  ipcMain.handle('db:load-project', async (_, projectId: string) => {
    const row: any = db.prepare('SELECT * FROM projects WHERE id = ?').get(projectId);
    
    if (!row) {
      throw new Error('Project not found');
    }

    const data = JSON.parse(row.data);
    
    return {
      id: row.id,
      name: row.name,
      description: row.description,
      ...data,
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at),
    };
  });

  // Get all projects
  ipcMain.handle('db:get-projects', async () => {
    const rows = db.prepare('SELECT id, name, description, created_at, updated_at FROM projects ORDER BY updated_at DESC').all();
    
    return rows.map((row: any) => ({
      id: row.id,
      name: row.name,
      description: row.description,
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at),
    }));
  });

  // Export data
  ipcMain.handle('db:export', async (_, format: 'json' | 'csv', data: any) => {
    if (format === 'json') {
      return JSON.stringify(data, null, 2);
    } else {
      // Simple CSV conversion
      if (!Array.isArray(data) || data.length === 0) {
        return '';
      }
      const headers = Object.keys(data[0]);
      const csvRows = [
        headers.join(','),
        ...data.map((row: any) =>
          headers.map((h) => {
            const val = row[h];
            if (val === null || val === undefined) return '';
            if (typeof val === 'string' && (val.includes(',') || val.includes('"'))) {
              return `"${val.replace(/"/g, '""')}"`;
            }
            return String(val);
          }).join(',')
        ),
      ];
      return csvRows.join('\n');
    }
  });
}

interface Device {
  id?: string;
  name: string;
  type?: string;
  ipAddress?: string;
  macAddress?: string;
  manufacturer?: string;
  model?: string;
  protocol?: string;
  lastSeen?: Date;
  metadata?: Record<string, any>;
}

interface DeviceFilter {
  type?: string;
  protocol?: string;
  subnet?: string;
}

interface Project {
  id?: string;
  name: string;
  description?: string;
  devices: Device[];
  modbusConfigs?: any[];
  opcuaConfigs?: any[];
  restCollections?: any[];
}
