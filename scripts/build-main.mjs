import { build } from 'esbuild';
import { fileURLToPath } from 'url';
import path from 'path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const isDev = process.argv.includes('--dev');

const commonConfig = {
  bundle: true,
  platform: 'node',
  external: [
    'electron',
    'better-sqlite3',
    'serialport',
    '@serialport/bindings-cpp',
    'modbus-serial',
    'node-opcua-client',
    'mqtt',
    '@grpc/grpc-js',
    '@grpc/proto-loader',
  ],
  sourcemap: isDev,
  minify: !isDev,
  format: 'cjs',
  target: 'node20',
  define: {
    'process.env.NODE_ENV': isDev ? '"development"' : '"production"',
  },
};

await Promise.all([
  build({
    ...commonConfig,
    entryPoints: [path.join(root, 'src/main/index.ts')],
    outfile: path.join(root, 'dist/main/index.js'),
  }),
  build({
    ...commonConfig,
    entryPoints: [path.join(root, 'src/main/preload.ts')],
    outfile: path.join(root, 'dist/main/preload.js'),
  }),
]);

console.log('Main process build complete');
