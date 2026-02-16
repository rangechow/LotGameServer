/**
 * CLICK_COORDINATE_REQ 多线程压测工具
 *
 * 使用 Node.js worker_threads 实现多线程并发压测，
 * 每个 worker 线程独立管理一组 WebSocket 连接，充分利用多核 CPU。
 *
 * 使用方式:
 *   npx ts-node --project tsconfig.json scripts/bench-click.ts \
 *     [-c 10] [-d 10] [-r 100] [-w 4] [--host 127.0.0.1] [--port 9001]
 *
 * 参数说明:
 *   -c, --connections  并发 WS 连接数 (默认 10)
 *   -d, --duration     持续时间/秒 (默认 10)
 *   -r, --rate         每连接每秒请求数 (默认 100)
 *   -w, --workers      Worker 线程数 (默认 CPU 核心数，最多不超过连接数)
 *   --host             Gateway 地址 (默认 127.0.0.1)
 *   --port             Gateway WS 端口 (默认从配置读取)
 */

import {
  Worker,
  isMainThread,
  parentPort,
  workerData,
} from 'worker_threads';
import os from 'os';
import path from 'path';

// ============================================================
// 常量
// ============================================================

const CMD_CLICK_REQ  = 0x01100000;
const CMD_CLICK_RESP = 0x01100001;
const WS_MAGIC       = 0x4C17;
const WS_VERSION     = 2;
const WS_HEADER_SIZE = 16;

// ============================================================
// Worker → 主线程 消息类型
// ============================================================

interface WorkerReadyMsg {
  type: 'ready';
  workerId: number;
  connCount: number;
}

interface WorkerTickMsg {
  type: 'tick';
  workerId: number;
  sent: number;
  recv: number;
  errors: number;
  latencies: number[];  // 该秒内的延迟样本 (ms)
}

interface WorkerDoneMsg {
  type: 'done';
  workerId: number;
  totalSent: number;
  totalRecv: number;
  totalErrors: number;
}

interface WorkerErrorMsg {
  type: 'error';
  workerId: number;
  message: string;
}

type WorkerMessage = WorkerReadyMsg | WorkerTickMsg | WorkerDoneMsg | WorkerErrorMsg;

// 主线程 → Worker 消息类型
interface MasterStartMsg {
  type: 'start';
}

// Worker 启动参数（通过 workerData 传递）
interface WorkerConfig {
  workerId: number;
  url: string;
  connections: number;
  rate: number;
  durationMs: number;
}

// ============================================================
// ==================== 主线程逻辑 ============================
// ============================================================

async function runMaster(): Promise<void> {
  const opts = parseArgs();
  const url = `ws://${opts.host}:${opts.port}`;

  // 确定 worker 数量，不超过连接数
  const workerCount = Math.min(opts.workers, opts.connections);
  const durationMs = opts.duration * 1000;

  console.log('========================================');
  console.log('   CLICK_COORDINATE_REQ 多线程压测工具');
  console.log('========================================');
  console.log(`目标地址:     ${url}`);
  console.log(`并发连接数:   ${opts.connections}`);
  console.log(`Worker线程数: ${workerCount}`);
  console.log(`持续时间:     ${opts.duration}s`);
  console.log(`每连接QPS:    ${opts.rate}`);
  console.log(`预期总QPS:    ${opts.connections * opts.rate}`);
  console.log('========================================\n');

  // 将连接均匀分配给每个 worker
  const connPerWorker = distributeConnections(opts.connections, workerCount);

  // 创建所有 worker
  const workers: Worker[] = [];
  const workerPromises: Promise<WorkerDoneMsg>[] = [];
  let readyCount = 0;

  // 聚合实时统计（每秒重置用于实时报告）
  const aggTick = {
    sent: 0,
    recv: 0,
    errors: 0,
    latencies: [] as number[],
  };

  // 全局延迟收集（仅在主线程，用于最终报告，不影响 Worker 测量精度）
  const globalLatencies: number[] = [];
  // 各 Worker 的累计统计
  const workerStats = new Map<number, { totalSent: number; totalRecv: number; totalErrors: number }>();

  const startTime = Date.now();
  let tickTimer: ReturnType<typeof setInterval> | null = null;

  for (let i = 0; i < workerCount; i++) {
    const config: WorkerConfig = {
      workerId: i,
      url,
      connections: connPerWorker[i],
      rate: opts.rate,
      durationMs,
    };

    // 使用 eval 模式创建 Worker：先注册 ts-node 让 .ts 文件可被 require，
    // 再加载当前文件。这样 Worker 线程在 CJS 上下文中运行，require() 可用。
    const tsconfigPath = path.resolve(__dirname, '..', 'tsconfig.json').replace(/\\/g, '/');
    const workerFile = __filename.replace(/\\/g, '/');
    const workerBootstrap = [
      `require('ts-node').register({ project: '${tsconfigPath}' });`,
      `require('${workerFile}');`,
    ].join('\n');

    const worker = new Worker(workerBootstrap, {
      eval: true,
      workerData: config,
    });

    const donePromise = new Promise<WorkerDoneMsg>((resolve, reject) => {
      worker.on('message', (msg: WorkerMessage) => {
        switch (msg.type) {
          case 'ready':
            readyCount++;
            console.log(`  Worker#${msg.workerId} 就绪 (${msg.connCount} 连接)`);

            // 所有 worker 就绪后，发 start 信号
            if (readyCount === workerCount) {
              console.log(`\n✓ 所有 ${workerCount} 个 Worker 已就绪，开始压测...\n`);

              // 启动秒级报告定时器
              tickTimer = setInterval(() => {
                printTickReport(startTime, aggTick);
              }, 1000);

              for (const w of workers) {
                w.postMessage({ type: 'start' } as MasterStartMsg);
              }
            }
            break;

          case 'tick':
            aggTick.sent += msg.sent;
            aggTick.recv += msg.recv;
            aggTick.errors += msg.errors;
            // 累加到各 Worker 统计
            {
              const ws = workerStats.get(msg.workerId) || { totalSent: 0, totalRecv: 0, totalErrors: 0 };
              ws.totalSent += msg.sent;
              ws.totalRecv += msg.recv;
              ws.totalErrors += msg.errors;
              workerStats.set(msg.workerId, ws);
            }
            // 每秒延迟数据：同时写入实时聚合和全局收集
            for (let j = 0; j < msg.latencies.length; j++) {
              aggTick.latencies.push(msg.latencies[j]);
              globalLatencies.push(msg.latencies[j]);
            }
            break;

          case 'done':
            resolve(msg);
            break;

          case 'error':
            console.error(`Worker#${msg.workerId} 错误: ${msg.message}`);
            break;
        }
      });

      worker.on('error', (err) => {
        reject(err);
      });

      worker.on('exit', (code) => {
        if (code !== 0) {
          reject(new Error(`Worker#${i} 异常退出，退出码=${code}`));
        }
      });
    });

    workers.push(worker);
    workerPromises.push(donePromise);
  }

  console.log(`正在启动 ${workerCount} 个 Worker 线程...`);

  // 等待所有 worker 完成
  let results: WorkerDoneMsg[];
  try {
    results = await Promise.all(workerPromises);
  } catch (err: any) {
    console.error(`压测异常: ${err.message}`);
    process.exit(1);
  }

  // 停止实时报告
  if (tickTimer) clearInterval(tickTimer);

  // 等待最后的响应（宽限 500ms）
  await new Promise((r) => setTimeout(r, 500));

  // 聚合最终统计（使用主线程收集的全局延迟数据 + Worker 统计）
  printFinalReport(results, startTime, globalLatencies, workerStats);

  // 终止所有 worker
  for (const w of workers) {
    await w.terminate();
  }

  process.exit(0);
}

// ============================================================
// 主线程：参数解析
// ============================================================

function parseArgs(): {
  connections: number;
  duration: number;
  rate: number;
  workers: number;
  host: string;
  port: number;
} {
  const args = process.argv.slice(2);
  let connections = 10;
  let duration = 10;
  let rate = 100;
  let workers = os.cpus().length;
  let host = '127.0.0.1';
  let port = 0;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    const next = args[i + 1];
    switch (arg) {
      case '-c':
      case '--connections':
        connections = parseInt(next, 10);
        i++;
        break;
      case '-d':
      case '--duration':
        duration = parseInt(next, 10);
        i++;
        break;
      case '-r':
      case '--rate':
        rate = parseInt(next, 10);
        i++;
        break;
      case '-w':
      case '--workers':
        workers = parseInt(next, 10);
        i++;
        break;
      case '--host':
        host = next;
        i++;
        break;
      case '--port':
        port = parseInt(next, 10);
        i++;
        break;
    }
  }

  // 如果未指定端口，从配置文件读取
  if (port === 0) {
    try {
      const { loadConfig, z } = require('../packages/config/src');
      const configSchema = z.object({
        gateway: z.object({ wsPort: z.number() }),
      });
      const config = loadConfig(configSchema);
      port = config.gateway.wsPort;
    } catch {
      port = 9001;
    }
  }

  return { connections, duration, rate, workers, host, port };
}

// ============================================================
// 主线程：工具函数
// ============================================================

/**
 * 将 totalConns 个连接均匀分配给 workerCount 个 worker
 * 例如 13 个连接分给 4 个 worker: [4, 3, 3, 3]
 */
function distributeConnections(totalConns: number, workerCount: number): number[] {
  const base = Math.floor(totalConns / workerCount);
  const remainder = totalConns % workerCount;
  const result: number[] = [];
  for (let i = 0; i < workerCount; i++) {
    result.push(base + (i < remainder ? 1 : 0));
  }
  return result;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.max(0, idx)];
}

/**
 * 打印每秒实时统计报告，并重置聚合计数器
 */
function printTickReport(
  startTime: number,
  agg: { sent: number; recv: number; errors: number; latencies: number[] },
): void {
  const elapsed = ((Date.now() - startTime) / 1000).toFixed(0);
  const sorted = agg.latencies.slice().sort((a, b) => a - b);
  const p50 = percentile(sorted, 50);
  const p95 = percentile(sorted, 95);
  const p99 = percentile(sorted, 99);

  console.log(
    `[${elapsed}s] QPS=${agg.recv} | 发送=${agg.sent} 响应=${agg.recv} 错误=${agg.errors} | ` +
    `延迟(ms) p50=${p50.toFixed(2)} p95=${p95.toFixed(2)} p99=${p99.toFixed(2)}`
  );

  // 重置
  agg.sent = 0;
  agg.recv = 0;
  agg.errors = 0;
  agg.latencies = [];
}

/**
 * 打印最终聚合报告
 * @param results Worker done 消息列表
 * @param startTime 压测开始时间
 * @param globalLatencies 主线程从 tick 消息收集的所有延迟样本
 * @param workerStats 主线程从 tick 消息累计的各 Worker 统计
 */
function printFinalReport(
  results: WorkerDoneMsg[],
  startTime: number,
  globalLatencies: number[],
  workerStats: Map<number, { totalSent: number; totalRecv: number; totalErrors: number }>,
): void {
  const durationMs = Date.now() - startTime;
  const durationSec = durationMs / 1000;

  let totalSent = 0;
  let totalRecv = 0;
  let totalErrors = 0;

  for (const r of results) {
    totalSent += r.totalSent;
    totalRecv += r.totalRecv;
    totalErrors += r.totalErrors;
  }

  // 使用主线程从 tick 收集的延迟数据（不受 Worker GC 影响）
  const sorted = globalLatencies.sort((a, b) => a - b);

  console.log('\n========================================');
  console.log('           压测最终报告');
  console.log('========================================');
  console.log(`Worker线程数:  ${results.length}`);
  console.log(`持续时间:      ${durationSec.toFixed(2)}s`);
  console.log(`总发送:        ${totalSent}`);
  console.log(`总成功响应:    ${totalRecv}`);
  console.log(`总失败:        ${totalErrors}`);
  console.log(`丢失/超时:     ${totalSent - totalRecv - totalErrors}`);
  console.log(`总QPS:         ${(totalRecv / durationSec).toFixed(2)}`);

  // 分 worker 统计（使用主线程累计的统计，done 消息作为补充）
  console.log('--- 各 Worker 统计 ---');
  for (const r of results) {
    // 优先使用 done 消息的精确统计
    const wQps = (r.totalRecv / durationSec).toFixed(2);
    console.log(`  Worker#${r.workerId}: 发送=${r.totalSent} 响应=${r.totalRecv} 错误=${r.totalErrors} QPS=${wQps}`);
  }

  console.log('--- 延迟分布 (ms) ---');
  if (sorted.length > 0) {
    let sum = 0;
    for (const v of sorted) sum += v;
    console.log(`  min:   ${sorted[0].toFixed(3)}`);
    console.log(`  max:   ${sorted[sorted.length - 1].toFixed(3)}`);
    console.log(`  avg:   ${(sum / sorted.length).toFixed(3)}`);
    console.log(`  p50:   ${percentile(sorted, 50).toFixed(3)}`);
    console.log(`  p95:   ${percentile(sorted, 95).toFixed(3)}`);
    console.log(`  p99:   ${percentile(sorted, 99).toFixed(3)}`);
    console.log(`  样本:  ${sorted.length}`);
  } else {
    console.log('  (无延迟样本)');
  }
  console.log('========================================');
}

// ============================================================
// ==================== Worker 线程逻辑 =======================
// ============================================================

if (!isMainThread) {
  runWorker(workerData as WorkerConfig);
}

async function runWorker(config: WorkerConfig): Promise<void> {
  // Worker 内部动态引入依赖（避免主线程加载时的副作用）
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const WebSocket = require('ws') as typeof import('ws');
  const { create, toBinary } = require('@bufbuild/protobuf') as typeof import('@bufbuild/protobuf');
  const {
    ClickCoordinateRequestSchema,
  } = require(
    '../packages/protocol/src/proto/generated/apps/netdemo/client-server/messages_pb'
  ) as typeof import('../packages/protocol/src/proto/generated/apps/netdemo/client-server/messages_pb');

  const port = parentPort!;
  const { workerId, url, connections, rate, durationMs } = config;

  // -------- 帧编码 --------
  function encodeClickFrame(msgId: number, x: number, y: number): Buffer {
    const msg = create(ClickCoordinateRequestSchema, { x, y });
    const payload = toBinary(ClickCoordinateRequestSchema, msg);
    const totalLen = WS_HEADER_SIZE + payload.length;
    const buf = Buffer.alloc(totalLen);
    const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);

    view.setUint16(0, WS_MAGIC);
    view.setUint8(2, WS_VERSION);
    view.setUint8(3, 0x00);
    view.setUint32(4, CMD_CLICK_REQ);
    view.setUint32(8, msgId);
    view.setUint32(12, payload.length);
    buf.set(payload, WS_HEADER_SIZE);

    return buf;
  }

  // -------- 统计 --------
  let totalSent = 0;
  let totalRecv = 0;
  let totalErrors = 0;

  // 秒级统计（通过 tick 上报给主线程）
  let secSent = 0;
  let secRecv = 0;
  let secErrors = 0;
  let secLatencies: number[] = [];

  // -------- 建立所有 WebSocket 连接 --------
  const wsList: InstanceType<typeof WebSocket>[] = [];

  try {
    const connectPromises: Promise<InstanceType<typeof WebSocket>>[] = [];

    for (let i = 0; i < connections; i++) {
      const p = new Promise<InstanceType<typeof WebSocket>>((resolve, reject) => {
        const ws = new WebSocket(url);
        ws.binaryType = 'nodebuffer';

        const timeout = setTimeout(() => {
          reject(new Error(`Worker#${workerId} 连接 #${i} 超时`));
          ws.close();
        }, 10000);

        ws.on('open', () => {
          clearTimeout(timeout);
          resolve(ws);
        });

        ws.on('error', (err: Error) => {
          clearTimeout(timeout);
          reject(err);
        });
      });
      connectPromises.push(p);
    }

    const readyWs = await Promise.all(connectPromises);
    wsList.push(...readyWs);
  } catch (err: any) {
    port.postMessage({
      type: 'error',
      workerId,
      message: `连接失败: ${err.message}`,
    } as WorkerErrorMsg);
    process.exit(1);
  }

  // 通知主线程：就绪
  port.postMessage({
    type: 'ready',
    workerId,
    connCount: wsList.length,
  } as WorkerReadyMsg);

  // -------- 等待主线程的 start 信号 --------
  await new Promise<void>((resolve) => {
    port.on('message', (msg: MasterStartMsg) => {
      if (msg.type === 'start') resolve();
    });
  });

  // -------- 开始发送 --------
  interface PendingReq {
    sentAt: bigint;
  }

  // 每个连接独立的 pending map 和 msgId 计数器
  const pendingMaps: Map<number, PendingReq>[] = [];
  const msgIdCounters: number[] = [];
  const sendTimers: ReturnType<typeof setInterval>[] = [];

  // 秒级 tick 上报定时器
  const tickTimer = setInterval(() => {
    port.postMessage({
      type: 'tick',
      workerId,
      sent: secSent,
      recv: secRecv,
      errors: secErrors,
      latencies: secLatencies,
    } as WorkerTickMsg);

    secSent = 0;
    secRecv = 0;
    secErrors = 0;
    secLatencies = [];
  }, 1000);

  for (let i = 0; i < wsList.length; i++) {
    const ws = wsList[i];
    const pending = new Map<number, PendingReq>();
    pendingMaps.push(pending);
    msgIdCounters.push(0);

    // 发送定时器
    const intervalMs = 1000 / rate;
    const timer = setInterval(() => {
      const msgId = ++msgIdCounters[i];
      const x = Math.floor(Math.random() * 1001);
      const y = Math.floor(Math.random() * 1001);
      const frame = encodeClickFrame(msgId, x, y);

      pending.set(msgId, { sentAt: process.hrtime.bigint() });
      totalSent++;
      secSent++;

      try {
        ws.send(frame, { binary: true });
      } catch {
        totalErrors++;
        secErrors++;
        pending.delete(msgId);
      }
    }, intervalMs);
    sendTimers.push(timer);

    // 接收响应
    ws.on('message', (raw: Buffer) => {
      const data = Buffer.isBuffer(raw) ? raw : Buffer.from(raw as any);
      if (data.length < WS_HEADER_SIZE) return;

      const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
      const msgCmd = view.getUint32(4);
      const msgId = view.getUint32(8);

      if (msgCmd === CMD_CLICK_RESP) {
        const req = pending.get(msgId);
        if (req) {
          const now = process.hrtime.bigint();
          const latencyMs = Number(now - req.sentAt) / 1_000_000;
          totalRecv++;
          secRecv++;
          // 仅写入每秒窗口数组（每秒重置），不再维护全局增长数组
          // 全局延迟数据由主线程通过 tick 消息收集
          secLatencies.push(latencyMs);
          pending.delete(msgId);
        }
      }
    });

    ws.on('error', () => {
      totalErrors++;
      secErrors++;
    });
  }

  // -------- 到期自动停止 --------
  await new Promise<void>((resolve) => setTimeout(resolve, durationMs));

  // 清理
  clearInterval(tickTimer);
  for (const t of sendTimers) clearInterval(t);

  // 发送最后一个 tick（收尾数据）
  if (secSent > 0 || secRecv > 0) {
    port.postMessage({
      type: 'tick',
      workerId,
      sent: secSent,
      recv: secRecv,
      errors: secErrors,
      latencies: secLatencies,
    } as WorkerTickMsg);
  }

  // 给一点时间接收最后的响应
  await new Promise<void>((resolve) => setTimeout(resolve, 300));

  // 关闭所有连接
  for (const ws of wsList) {
    try { ws.close(1000); } catch { /* ignore */ }
  }

  // 上报最终统计（不再传递 allLatencies，由主线程从 tick 数据汇总）
  port.postMessage({
    type: 'done',
    workerId,
    totalSent,
    totalRecv,
    totalErrors,
  } as WorkerDoneMsg);
}

// 启动主线程
if (isMainThread) {
  runMaster().catch((err) => {
    console.error('压测工具异常退出:', err);
    process.exit(1);
  });
}
