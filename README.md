# Industrial Network ToolSuite

A unified cross-platform desktop application for testing and debugging industrial network protocols.

## Features

- **Network Scanner** — Discover devices on your subnet using ARP/ping with MAC vendor lookup
- **Modbus Client** — TCP/RTU communication with full function code support (FC01-FC16)
- **Modbus Simulator** — Emulate Modbus slave devices for testing
- **OPC UA Client** — Browse servers, read/write values, create subscriptions
- **REST API Client** — Postman-like HTTP testing with collections and environments
- **Port Scanner** — TCP/UDP port scanning with service detection
- **Device Inventory** — SQLite database for managing discovered devices

## Tech Stack

- **Electron 29** — Cross-platform desktop framework
- **React 18 + TypeScript** — UI framework
- **Vite** — Build tooling
- **Tailwind CSS** — Styling
- **SQLite (better-sqlite3)** — Local database
- **modbus-serial** — Modbus TCP/RTU
- **node-opcua-client** — OPC UA

## Getting Started

### Prerequisites

- Node.js 20+
- npm or yarn
- On Windows: Build tools for native modules (`npm install --global windows-build-tools`)
- On macOS: Xcode Command Line Tools
- On Linux: `build-essential` package

### Installation

```bash
# Clone the repository
git clone <repo-url>
cd industrial-network-toolsuite

# Install dependencies
npm install

# Rebuild native modules for Electron
npm run postinstall
```

### Development

```bash
# Start development server (hot reload)
npm run dev
```

This will:
1. Start Vite dev server for the renderer on port 5173
2. Wait for it to be ready
3. Start Electron with the main process

### Building

```bash
# Build for production
npm run build

# Package for distribution
npm run package        # Current platform
npm run package:win    # Windows
npm run package:mac    # macOS
npm run package:linux  # Linux
```

## Project Structure

```
industrial-network-toolsuite/
├── src/
│   ├── main/                 # Electron main process
│   │   ├── index.ts          # Main entry point
│   │   ├── preload.ts        # Secure IPC bridge
│   │   └── ipc/              # IPC handlers
│   │       ├── network.ts    # Network scanning
│   │       ├── modbus.ts     # Modbus client
│   │       ├── opcua.ts      # OPC UA client
│   │       ├── rest.ts       # REST client
│   │       └── database.ts   # SQLite operations
│   └── renderer/             # React frontend
│       ├── App.tsx           # Main app with routing
│       ├── pages/            # Page components
│       ├── components/       # Reusable components
│       ├── hooks/            # Custom React hooks
│       ├── stores/           # Zustand state stores
│       └── styles/           # CSS/Tailwind
├── dist/                     # Build output
├── release/                  # Packaged installers
└── package.json
```

## IPC Architecture

The app uses Electron's context isolation for security. All communication between
renderer and main process goes through the `preload.ts` bridge:

```typescript
// Renderer (React)
const result = await window.electronAPI.modbus.connect({
  type: 'tcp',
  host: '192.168.1.100',
  port: 502,
  slaveId: 1
});

// Main process (ipc/modbus.ts)
ipcMain.handle('modbus:connect', async (_, config) => {
  // Handle connection
});
```

## Platform-Specific Notes

### Network Scanning
- Requires elevated privileges for raw ARP scanning
- Falls back to ping + ARP table lookup on standard permissions

### Serial Ports (Modbus RTU)
- Requires `serialport` native module
- USB adapters should work out of the box
- Check permissions on Linux (`dialout` group)

### Windows Firewall
- May need to allow the app for network scanning to work properly

## Known Limitations

1. **PROFINET** — Layer 2 protocol support requires additional native bindings (planned)
2. **Raw Sockets** — ARP scanning needs admin/root on some platforms
3. **OPC UA Security** — Certificate management UI not yet implemented

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Submit a pull request

## License

MIT
