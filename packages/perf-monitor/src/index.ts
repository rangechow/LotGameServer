import type { HandlerDef } from '../../handler-registry/src';
import type { Logger } from '../../logger/src/logger';
import * as dgram from 'dgram';

// ============================================================
// 环形缓冲区 —— 固定大小，避免内存无限增长
// ============================================================

class RingBuffer {
  private buffer: Float64Array;
  private head = 0;       // 下一个写入位置
  private count = 0;      // 当前有效样本数

  constructor(private readonly capacity: number) {
    this.buffer = new Float64Array(capacity);
  }

  /** 写入一个样本 */
  push(value: number): void {
    this.buffer[this.head] = value;
    this.head = (this.head + 1) % this.capacity;
    if (this.count < this.capacity) {
      this.count++;
    }
  }

  /** 获取当前所有有效样本（已排序副本） */
  getSorted(): Float64Array {
    if (this.count === 0) return new Float64Array(0);
    const arr = new Float64Array(this.count);
    if (this.count < this.capacity) {
      // 未写满，从 0 到 count
      arr.set(this.buffer.subarray(0, this.count));
    } else {
      // 已写满，head 指向最旧的数据
      const tailLen = this.capacity - this.head;
      arr.set(this.buffer.subarray(this.head, this.head + tailLen), 0);
      arr.set(this.buffer.subarray(0, this.head), tailLen);
    }
    arr.sort();
    return arr;
  }

  /** 当前样本数 */
  get size(): number {
    return this.count;
  }

  /** 重置 */
  reset(): void {
    this.head = 0;
    this.count = 0;
  }
}

// ============================================================
// 单条命令的统计数据
// ============================================================

interface CmdStats {
  requestCount: number;
  errorCount: number;
  latencies: RingBuffer;
}

// ============================================================
// 公开的统计快照类型
// ============================================================

export interface LatencySnapshot {
  min: number;
  max: number;
  avg: number;
  p50: number;
  p95: number;
  p99: number;
  samples: number;
}

export interface CmdPerfSnapshot {
  cmd: number;
  cmdHex: string;
  requestCount: number;
  errorCount: number;
  latency: LatencySnapshot;
}

export interface PerfStats {
  cmds: CmdPerfSnapshot[];
  totalRequests: number;
  totalErrors: number;
}

// ============================================================
// 百分位计算辅助
// ============================================================

function percentile(sorted: Float64Array, p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.max(0, idx)];
}

function calcLatencySnapshot(ring: RingBuffer): LatencySnapshot {
  const sorted = ring.getSorted();
  if (sorted.length === 0) {
    return { min: 0, max: 0, avg: 0, p50: 0, p95: 0, p99: 0, samples: 0 };
  }
  let sum = 0;
  for (let i = 0; i < sorted.length; i++) {
    sum += sorted[i];
  }
  return {
    min: sorted[0],
    max: sorted[sorted.length - 1],
    avg: sum / sorted.length,
    p50: percentile(sorted, 50),
    p95: percentile(sorted, 95),
    p99: percentile(sorted, 99),
    samples: sorted.length,
  };
}

// ============================================================
// UDP 上报配置
// ============================================================

export interface PerfReporterConfig {
  serviceId: string;
  serviceType: string;
  perfSvrHost: string;
  perfSvrPort: number;
  intervalMs?: number; // 默认 10000ms
}

// ============================================================
// PerfMonitor
// ============================================================

/** 默认环形缓冲区大小（最近 N 个样本） */
const DEFAULT_RING_SIZE = 10000;

export class PerfMonitor {
  private stats = new Map<number, CmdStats>();
  private reportTimer: ReturnType<typeof setInterval> | null = null;
  private udpReportTimer: ReturnType<typeof setInterval> | null = null;
  private udpSocket: dgram.Socket | null = null;
  private readonly ringSize: number;

  constructor(ringSize: number = DEFAULT_RING_SIZE) {
    this.ringSize = ringSize;
  }

  /** 获取或创建某 cmd 的统计结构 */
  private getOrCreate(cmd: number): CmdStats {
    let s = this.stats.get(cmd);
    if (!s) {
      s = { requestCount: 0, errorCount: 0, latencies: new RingBuffer(this.ringSize) };
      this.stats.set(cmd, s);
    }
    return s;
  }

  /**
   * 记录一个请求的开始，返回结束回调。
   * 调用返回的 endFn 时自动计算延迟并记录。
   */
  recordStart(cmd: number): () => void {
    const startNs = process.hrtime.bigint();
    const s = this.getOrCreate(cmd);
    s.requestCount++;
    return () => {
      const endNs = process.hrtime.bigint();
      // 转换为毫秒（保留小数精度）
      const latencyMs = Number(endNs - startNs) / 1_000_000;
      s.latencies.push(latencyMs);
    };
  }

  /** 记录一个错误 */
  recordError(cmd: number): void {
    this.getOrCreate(cmd).errorCount++;
  }

  /** 获取当前统计快照 */
  getStats(): PerfStats {
    let totalRequests = 0;
    let totalErrors = 0;
    const cmds: CmdPerfSnapshot[] = [];

    for (const [cmd, s] of this.stats) {
      totalRequests += s.requestCount;
      totalErrors += s.errorCount;
      cmds.push({
        cmd,
        cmdHex: `0x${cmd.toString(16).padStart(8, '0')}`,
        requestCount: s.requestCount,
        errorCount: s.errorCount,
        latency: calcLatencySnapshot(s.latencies),
      });
    }

    return { cmds, totalRequests, totalErrors };
  }

  /** 重置所有统计 */
  reset(): void {
    for (const s of this.stats.values()) {
      s.requestCount = 0;
      s.errorCount = 0;
      s.latencies.reset();
    }
  }

  /** 启动定期报告 */
  startReporter(intervalMs: number, logger: Logger): void {
    this.stopReporter();
    this.reportTimer = setInterval(() => {
      const stats = this.getStats();
      if (stats.totalRequests === 0) return;

      const lines: string[] = [
        `[PerfMonitor] ===== 性能报告 =====`,
        `[PerfMonitor] 总请求: ${stats.totalRequests}, 总错误: ${stats.totalErrors}`,
      ];

      for (const c of stats.cmds) {
        if (c.requestCount === 0) continue;
        const l = c.latency;
        lines.push(
          `[PerfMonitor] cmd=${c.cmdHex} | 请求=${c.requestCount} 错误=${c.errorCount} | ` +
          `延迟(ms): min=${l.min.toFixed(3)} max=${l.max.toFixed(3)} avg=${l.avg.toFixed(3)} ` +
          `p50=${l.p50.toFixed(3)} p95=${l.p95.toFixed(3)} p99=${l.p99.toFixed(3)} (${l.samples}样本)`
        );
      }

logger.info(__LOGSITE__, lines.join('\n'));
    }, intervalMs);

    // 不阻止进程退出
    if (this.reportTimer && typeof this.reportTimer === 'object' && 'unref' in this.reportTimer) {
      this.reportTimer.unref();
    }
  }

  /** 停止定期报告 */
  stopReporter(): void {
    if (this.reportTimer !== null) {
      clearInterval(this.reportTimer);
      this.reportTimer = null;
    }
  }

  /**
   * 启动 UDP 上报器，定期将性能数据通过 UDP 发送到 perfsvr。
   */
  startUdpReporter(config: PerfReporterConfig): void {
    this.stopUdpReporter();

    const intervalMs = config.intervalMs ?? 10000;
    const socket = dgram.createSocket('udp4');
    socket.unref(); // 不阻止进程退出
    this.udpSocket = socket;

    this.udpReportTimer = setInterval(() => {
      const stats = this.getStats();
      if (stats.totalRequests === 0) return;

      const payload = JSON.stringify({
        serviceId: config.serviceId,
        serviceType: config.serviceType,
        timestamp: Date.now(),
        stats,
      });

      const buf = Buffer.from(payload, 'utf-8');
      socket.send(buf, 0, buf.length, config.perfSvrPort, config.perfSvrHost, (err) => {
        if (err) {
          // UDP 发送失败静默处理，不影响业务
        }
      });
    }, intervalMs);

    // 不阻止进程退出
    if (this.udpReportTimer && typeof this.udpReportTimer === 'object' && 'unref' in this.udpReportTimer) {
      this.udpReportTimer.unref();
    }
  }

  /** 停止 UDP 上报器 */
  stopUdpReporter(): void {
    if (this.udpReportTimer !== null) {
      clearInterval(this.udpReportTimer);
      this.udpReportTimer = null;
    }
    if (this.udpSocket !== null) {
      this.udpSocket.close();
      this.udpSocket = null;
    }
  }
}

// ============================================================
// wrapHandlers —— 非侵入性包装，自动记录性能指标
// ============================================================

/**
 * 包装 handler 列表，为每个 handler 自动添加性能监控。
 * 原始 handler 逻辑不受影响。
 */
export function wrapHandlers(handlers: HandlerDef[], monitor: PerfMonitor): HandlerDef[] {
  return handlers.map((h) => ({
    cmd: h.cmd,
    handler: async (header, payload, ctx) => {
      const endFn = monitor.recordStart(h.cmd);
      try {
        await h.handler(header, payload, ctx);
      } catch (err) {
        monitor.recordError(h.cmd);
        throw err;
      } finally {
        endFn();
      }
    },
  }));
}
