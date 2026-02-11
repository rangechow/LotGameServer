import * as dgram from 'dgram';
import * as fs from 'fs';
import * as path from 'path';
import { loadConfig, z } from '../../../packages/config/src';
import { LOG_LEVELS, isLogLevel } from '../../../packages/logger/src';
import type { LogLevel } from '../../../packages/logger/src';
import { Lifecycle } from '../../../packages/lifecycle/src';

const configSchema = z.object({
  logsvr: z.object({
    udpPort: z.number().int().min(1).max(65535),
    logLevel: z.enum(['debug', 'info', 'warn', 'error']).default('debug'),
    logDir: z.string().default('logs'),
  }),
});

const config = loadConfig(configSchema);

const serverLevel: LogLevel = config.logsvr.logLevel;
const serverLevelNum = LOG_LEVELS[serverLevel];
const logDir = path.resolve(process.cwd(), config.logsvr.logDir);

// Ensure log directory exists
if (!fs.existsSync(logDir)) {
  fs.mkdirSync(logDir, { recursive: true });
}

// --- Per-service, hourly file rotation ---
const streams = new Map<string, fs.WriteStream>();

function getHourStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const h = String(now.getHours()).padStart(2, '0');
  return `${y}${m}${d}${h}`;
}

function getWriteStream(processName: string): fs.WriteStream {
  const hourStr = getHourStr();
  const key = `${processName}-${hourStr}`;

  const existing = streams.get(key);
  if (existing) return existing;

  // Close streams from previous hours for this processName
  for (const [k, s] of streams) {
    if (k.startsWith(`${processName}-`) && k !== key) {
      s.end();
      streams.delete(k);
    }
  }

  const filePath = path.join(logDir, `${key}.log`);
  const stream = fs.createWriteStream(filePath, { flags: 'a' });
  streams.set(key, stream);
  return stream;
}

// --- Level filtering ---
function shouldLog(levelStr: string): boolean {
  const lower = levelStr.toLowerCase();
  if (!isLogLevel(lower)) return true; // unknown level, let it through
  return LOG_LEVELS[lower] >= serverLevelNum;
}

// --- Parse message fields ---
function parseMessage(line: string): { level: string; processName: string } | null {
  const firstPipe = line.indexOf('|');
  if (firstPipe === -1) return null;
  const secondPipe = line.indexOf('|', firstPipe + 1);
  if (secondPipe === -1) return null;
  const thirdPipe = line.indexOf('|', secondPipe + 1);

  const level = line.substring(firstPipe + 1, secondPipe);
  const processName = thirdPipe === -1
    ? 'unknown'
    : line.substring(secondPipe + 1, thirdPipe);

  return { level, processName: processName || 'unknown' };
}

// --- UDP server ---
const server = dgram.createSocket('udp4');

server.on('message', (msg: Buffer) => {
  const line = msg.toString('utf-8');

  const parsed = parseMessage(line);
  if (!parsed) return;

  if (!shouldLog(parsed.level)) return;

  // Write to per-service file and console
  const stream = getWriteStream(parsed.processName);
  stream.write(line + '\n');
  process.stdout.write(line + '\n');
});

server.on('error', (err) => {
  console.error(`[logsvr] Server error: ${err.message}`);
  server.close();
});

server.bind(config.logsvr.udpPort, () => {
  console.log(`[logsvr] UDP server listening on port ${config.logsvr.udpPort}`);
  console.log(`[logsvr] Log level: ${serverLevel}, log dir: ${logDir}`);
});

// --- Lifecycle ---
const consoleLogger = {
  info: (msg: string) => console.log(`[logsvr] ${msg}`),
  warn: (msg: string) => console.warn(`[logsvr] ${msg}`),
  error: (msg: string) => console.error(`[logsvr] ${msg}`),
};

const lifecycle = new Lifecycle({ logger: consoleLogger });
lifecycle.onShutdown('udp-server', () => {
  return new Promise<void>((resolve) => {
    server.close(() => resolve());
  });
});
lifecycle.onShutdown('log-streams', () => {
  const promises: Promise<void>[] = [];
  for (const [, stream] of streams) {
    promises.push(new Promise<void>((resolve) => {
      stream.end(() => resolve());
    }));
  }
  return Promise.all(promises).then(() => {});
});
lifecycle.install();
