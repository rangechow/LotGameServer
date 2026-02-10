import WebSocket from 'ws';
import { loadConfig, z } from '../packages/config/src';

const configSchema = z.object({
  gateway: z.object({
    wsPort: z.number(),
  }),
});

const config = loadConfig(configSchema);
const url = `ws://127.0.0.1:${config.gateway.wsPort}`;

console.log(`[test] Connecting to ${url}...`);

const ws = new WebSocket(url);
const TIMEOUT = 5000;

const timer = setTimeout(() => {
  console.error('[test] FAIL: Timeout waiting for response');
  ws.close();
  process.exit(1);
}, TIMEOUT);

ws.on('open', () => {
  console.log('[test] Connected. Sending "hello"...');
  ws.send('hello');
});

ws.on('message', (raw: Buffer | string) => {
  clearTimeout(timer);
  const data = typeof raw === 'string' ? raw : raw.toString('utf-8');
  console.log(`[test] Received: "${data}"`);

  if (data === 'world') {
    console.log('[test] PASS: hello → world');
    ws.close();
    process.exit(0);
  } else {
    console.error(`[test] FAIL: Expected "world", got "${data}"`);
    ws.close();
    process.exit(1);
  }
});

ws.on('error', (err) => {
  clearTimeout(timer);
  console.error(`[test] FAIL: Connection error: ${err.message}`);
  process.exit(1);
});

ws.on('close', () => {
  clearTimeout(timer);
});
