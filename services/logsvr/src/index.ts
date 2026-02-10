import * as dgram from 'dgram';
import * as fs from 'fs';
import * as path from 'path';
import { loadConfig, z } from '../../../packages/config/src';
import { LOG_LEVELS, isLogLevel } from '../../../packages/logger/src';
import type { LogLevel } from '../../../packages/logger/src';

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

// --- Date-based file rotation ---
let currentDate = '';
let writeStream: fs.WriteStream | null = null;

function getDateStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getWriteStream(): fs.WriteStream {
  const dateStr = getDateStr();
  if (dateStr !== currentDate || !writeStream) {
    if (writeStream) {
      writeStream.end();
    }
    currentDate = dateStr;
    const filePath = path.join(logDir, `app-${dateStr}.log`);
    writeStream = fs.createWriteStream(filePath, { flags: 'a' });
  }
  return writeStream;
}

// --- Level filtering ---
function shouldLog(levelStr: string): boolean {
  const lower = levelStr.toLowerCase();
  if (!isLogLevel(lower)) return true; // unknown level, let it through
  return LOG_LEVELS[lower] >= serverLevelNum;
}

// --- UDP server ---
const server = dgram.createSocket('udp4');

server.on('message', (msg: Buffer) => {
  const line = msg.toString('utf-8');

  // Parse level from format: time|LEVEL|...
  const firstPipe = line.indexOf('|');
  if (firstPipe === -1) return;
  const secondPipe = line.indexOf('|', firstPipe + 1);
  if (secondPipe === -1) return;
  const level = line.substring(firstPipe + 1, secondPipe);

  if (!shouldLog(level)) return;

  // Write to file and console
  const stream = getWriteStream();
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
