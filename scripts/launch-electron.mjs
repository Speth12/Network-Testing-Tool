import { spawn } from 'child_process';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const electronPath = require('electron');

// Remove ELECTRON_RUN_AS_NODE so the binary runs as a full Electron app
// (VS Code sets this in its terminal, which would otherwise make Electron
//  run as a plain Node.js process without the browser/Chromium stack)
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;

const child = spawn(String(electronPath), ['.'], {
  env,
  stdio: 'inherit',
});

child.on('close', (code) => process.exit(code ?? 0));
