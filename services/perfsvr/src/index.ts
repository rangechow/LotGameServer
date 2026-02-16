import { loadConfig, z } from '../../../packages/config/src';
import { Lifecycle } from '../../../packages/lifecycle/src';
import { PerfStore } from './systems/perf-store';
import { PerfReceiver } from './systems/perf-receiver';
import { PerfHttpServer } from './systems/http-server';

// --- Config ---
const configSchema = z.object({
  perfsvr: z.object({
    udpPort: z.number().int().min(1).max(65535),
    httpPort: z.number().int().min(1).max(65535),
  }),
});

const config = loadConfig(configSchema);

// --- Systems ---
const store = new PerfStore();
const receiver = new PerfReceiver(config.perfsvr.udpPort, store);
const httpServer = new PerfHttpServer(config.perfsvr.httpPort, store);

// --- 启动服务 ---
async function main(): Promise<void> {
  await receiver.start();
  await httpServer.start();
  console.log(`[perfsvr] PerfSvr 启动完成`);
  console.log(`[perfsvr] UDP: ${config.perfsvr.udpPort}, HTTP: ${config.perfsvr.httpPort}`);
}

main().catch((err) => {
  console.error(`[perfsvr] 启动失败:`, err);
  process.exit(1);
});

// --- Lifecycle ---
const consoleLogger = {
  info: (msg: string) => console.log(`[perfsvr] ${msg}`),
  warn: (msg: string) => console.warn(`[perfsvr] ${msg}`),
  error: (msg: string) => console.error(`[perfsvr] ${msg}`),
};

const lifecycle = new Lifecycle({ logger: consoleLogger });
lifecycle.onShutdown('udp-receiver', () => receiver.close());
lifecycle.onShutdown('http-server', () => httpServer.close());
lifecycle.install();
