import type { PerfStats } from '../../../../packages/perf-monitor/src';

// ============================================================
// 服务性能数据结构
// ============================================================

export interface ServicePerfData {
  serviceId: string;
  serviceType: string;
  lastUpdateTime: number;
  stats: PerfStats;
}

// ============================================================
// 历史数据点 —— 用于折线图
// ============================================================

export interface HistoryPoint {
  timestamp: number;
  /** 累计总请求数 */
  totalRequests: number;
  /** 累计总错误数 */
  totalErrors: number;
  /** 每秒请求速率（requestsPerSec） */
  requestsPerSec: number;
  /** 每秒错误速率（errorsPerSec） */
  errorsPerSec: number;
  cmds: {
    cmdHex: string;
    /** 累计请求数 */
    requestCount: number;
    /** 累计错误数 */
    errorCount: number;
    /** 每秒请求速率 */
    requestsPerSec: number;
    /** 每秒错误速率 */
    errorsPerSec: number;
    avgLatency: number;
    p95Latency: number;
    p99Latency: number;
  }[];
}

export interface ServiceHistory {
  serviceId: string;
  serviceType: string;
  points: HistoryPoint[];
}

// ============================================================
// 默认保留的历史数据点数（10s 间隔 * 360 = 1小时）
// ============================================================

const DEFAULT_HISTORY_SIZE = 360;

// ============================================================
// PerfStore —— 存储各服务的最新性能数据 + 历史时间序列
// ============================================================

export class PerfStore {
  private data = new Map<string, ServicePerfData>();
  /** 每个服务的历史数据环形缓冲区 */
  private history = new Map<string, HistoryPoint[]>();
  /** 记录每个服务上一次上报的快照，用于计算速率差值 */
  private lastSnapshot = new Map<string, { timestamp: number; stats: PerfStats }>();
  private readonly historySize: number;

  constructor(historySize: number = DEFAULT_HISTORY_SIZE) {
    this.historySize = historySize;
  }

  /**
   * 更新某个服务的性能数据
   */
  update(serviceId: string, serviceType: string, timestamp: number, stats: PerfStats): void {
    this.data.set(serviceId, {
      serviceId,
      serviceType,
      lastUpdateTime: timestamp,
      stats,
    });

    // 记录历史数据点
    let points = this.history.get(serviceId);
    if (!points) {
      points = [];
      this.history.set(serviceId, points);
    }

    // 计算速率：当前值 - 上一次值，除以时间间隔（秒）
    const prev = this.lastSnapshot.get(serviceId);
    let requestsPerSec = 0;
    let errorsPerSec = 0;
    let dtSec = 1; // 默认 1 秒，防止除零

    if (prev) {
      dtSec = Math.max((timestamp - prev.timestamp) / 1000, 0.001); // 至少 1ms
      requestsPerSec = Math.max(0, stats.totalRequests - prev.stats.totalRequests) / dtSec;
      errorsPerSec = Math.max(0, stats.totalErrors - prev.stats.totalErrors) / dtSec;
    }

    // 构建每个 cmd 的速率
    const prevCmdMap = new Map<string, { requestCount: number; errorCount: number }>();
    if (prev) {
      for (const c of prev.stats.cmds) {
        prevCmdMap.set(c.cmdHex, { requestCount: c.requestCount, errorCount: c.errorCount });
      }
    }

    const point: HistoryPoint = {
      timestamp,
      totalRequests: stats.totalRequests,
      totalErrors: stats.totalErrors,
      requestsPerSec: Math.round(requestsPerSec * 100) / 100,
      errorsPerSec: Math.round(errorsPerSec * 100) / 100,
      cmds: stats.cmds.map((cmd) => {
        const prevCmd = prevCmdMap.get(cmd.cmdHex);
        let cmdReqPerSec = 0;
        let cmdErrPerSec = 0;
        if (prevCmd) {
          cmdReqPerSec = Math.max(0, cmd.requestCount - prevCmd.requestCount) / dtSec;
          cmdErrPerSec = Math.max(0, cmd.errorCount - prevCmd.errorCount) / dtSec;
        }
        return {
          cmdHex: cmd.cmdHex,
          requestCount: cmd.requestCount,
          errorCount: cmd.errorCount,
          requestsPerSec: Math.round(cmdReqPerSec * 100) / 100,
          errorsPerSec: Math.round(cmdErrPerSec * 100) / 100,
          avgLatency: cmd.latency.avg,
          p95Latency: cmd.latency.p95,
          p99Latency: cmd.latency.p99,
        };
      }),
    };

    // 保存当前快照作为下次计算的基准
    this.lastSnapshot.set(serviceId, { timestamp, stats });

    points.push(point);

    // 环形缓冲：超出容量则移除最旧的
    if (points.length > this.historySize) {
      points.shift();
    }
  }

  /**
   * 获取所有服务的性能数据
   */
  getAll(): ServicePerfData[] {
    return Array.from(this.data.values());
  }

  /**
   * 获取指定服务的性能数据
   */
  get(serviceId: string): ServicePerfData | undefined {
    return this.data.get(serviceId);
  }

  /**
   * 获取所有服务的历史数据
   */
  getAllHistory(): ServiceHistory[] {
    const result: ServiceHistory[] = [];
    for (const [serviceId, points] of this.history) {
      const svc = this.data.get(serviceId);
      result.push({
        serviceId,
        serviceType: svc?.serviceType ?? 'unknown',
        points,
      });
    }
    return result;
  }

  /**
   * 将历史数据序列化为 JSON 字符串（供 HTTP API 使用）
   */
  toHistoryJson(): string {
    return JSON.stringify(this.getAllHistory());
  }

  /**
   * 生成 Prometheus 格式的 metrics 字符串（summary 类型）
   */
  toPrometheus(): string {
    const lines: string[] = [];
    const allData = this.getAll();

    if (allData.length === 0) {
      return '# No data available\n';
    }

    // --- 每个 handler 的请求计数 ---
    lines.push('# HELP game_handler_requests_total Total handler requests');
    lines.push('# TYPE game_handler_requests_total counter');
    for (const svc of allData) {
      for (const cmd of svc.stats.cmds) {
        lines.push(
          `game_handler_requests_total{service_id="${svc.serviceId}",service_type="${svc.serviceType}",cmd="${cmd.cmdHex}"} ${cmd.requestCount}`
        );
      }
    }
    lines.push('');

    // --- 每个 handler 的错误计数 ---
    lines.push('# HELP game_handler_errors_total Total handler errors');
    lines.push('# TYPE game_handler_errors_total counter');
    for (const svc of allData) {
      for (const cmd of svc.stats.cmds) {
        lines.push(
          `game_handler_errors_total{service_id="${svc.serviceId}",service_type="${svc.serviceType}",cmd="${cmd.cmdHex}"} ${cmd.errorCount}`
        );
      }
    }
    lines.push('');

    // --- 每个 handler 的延迟（summary 类型） ---
    lines.push('# HELP game_handler_latency_ms Handler latency in milliseconds');
    lines.push('# TYPE game_handler_latency_ms summary');
    for (const svc of allData) {
      for (const cmd of svc.stats.cmds) {
        const labels = `service_id="${svc.serviceId}",service_type="${svc.serviceType}",cmd="${cmd.cmdHex}"`;
        const l = cmd.latency;
        lines.push(`game_handler_latency_ms{${labels},quantile="0.5"} ${l.p50.toFixed(3)}`);
        lines.push(`game_handler_latency_ms{${labels},quantile="0.95"} ${l.p95.toFixed(3)}`);
        lines.push(`game_handler_latency_ms{${labels},quantile="0.99"} ${l.p99.toFixed(3)}`);
        // count 使用样本数
        lines.push(`game_handler_latency_ms_count{${labels}} ${l.samples}`);
        // sum 使用 avg * samples 估算
        const sum = l.avg * l.samples;
        lines.push(`game_handler_latency_ms_sum{${labels}} ${sum.toFixed(3)}`);
      }
    }
    lines.push('');

    // --- 每个服务的总请求计数 ---
    lines.push('# HELP game_service_requests_total Total requests per service');
    lines.push('# TYPE game_service_requests_total counter');
    for (const svc of allData) {
      lines.push(
        `game_service_requests_total{service_id="${svc.serviceId}",service_type="${svc.serviceType}"} ${svc.stats.totalRequests}`
      );
    }
    lines.push('');

    // --- 每个服务的总错误计数 ---
    lines.push('# HELP game_service_errors_total Total errors per service');
    lines.push('# TYPE game_service_errors_total counter');
    for (const svc of allData) {
      lines.push(
        `game_service_errors_total{service_id="${svc.serviceId}",service_type="${svc.serviceType}"} ${svc.stats.totalErrors}`
      );
    }
    lines.push('');

    return lines.join('\n') + '\n';
  }
}
