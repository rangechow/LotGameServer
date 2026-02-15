import * as fs from 'fs';
import * as path from 'path';
import { loadConfig, z } from '../../../packages/config/src';
import type { LogLevel } from '../../../packages/logger/src';
import { Lifecycle } from '../../../packages/lifecycle/src';
import { LogWriter } from './systems/log-writer';
import { LogReceiver } from './systems/log-receiver';

const configSchema = z.object({
  logsvr: z.object({
    udpPort: z.number().int().min(1).max(65535),
    logLevel: z.enum(['debug', 'info', 'warn', 'error']).default('debug'),
    logDir: z.string().default('logs'),
  }),
});

const config = loadConfig(configSchema);

const serverLevel: LogLevel = config.logsvr.logLevel;
const logDir = path.resolve(process.cwd(), config.logsvr.logDir);

// Ensure log directory exists
if (!fs.existsSync(logDir)) {
  fs.mkdirSync(logDir, { recursive: true });
}

// --- Systems ---
const logWriter = new LogWriter(logDir);
const logReceiver = new LogReceiver(config.logsvr.udpPort, serverLevel, logWriter);

logReceiver.start().then(() => {
  console.log(`[logsvr] Log level: ${serverLevel}, log dir: ${logDir}`);
});

// --- Lifecycle ---
const consoleLogger = {
  info: (msg: string) => console.log(`[logsvr] ${msg}`),
  warn: (msg: string) => console.warn(`[logsvr] ${msg}`),
  error: (msg: string) => console.error(`[logsvr] ${msg}`),
};

const lifecycle = new Lifecycle({ logger: consoleLogger });
lifecycle.onShutdown('udp-server', () => logReceiver.close());
lifecycle.onShutdown('log-streams', () => logWriter.close());
lifecycle.install();
