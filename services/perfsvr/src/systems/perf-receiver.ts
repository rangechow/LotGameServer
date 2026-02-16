import * as dgram from 'dgram';
import type { PerfStats } from '../../../../packages/perf-monitor/src';
import type { PerfStore } from './perf-store';

// ============================================================
// UDP 上报消息格式
// ============================================================

interface PerfMessage {
  serviceId: string;
  serviceType: string;
  timestamp: number;
  stats: PerfStats;
}

// ============================================================
// PerfReceiver —— UDP 接收器，接收各服务上报的性能数据
// ============================================================

export class PerfReceiver {
  private readonly udpPort: number;
  private readonly store: PerfStore;
  private server: dgram.Socket | null = null;

  constructor(udpPort: number, store: PerfStore) {
    this.udpPort = udpPort;
    this.store = store;
  }

  /**
   * 启动 UDP 接收器，绑定端口并开始接收数据。
   */
  start(): Promise<void> {
    return new Promise<void>((resolve) => {
      const server = dgram.createSocket('udp4');
      this.server = server;

      server.on('message', (msg: Buffer) => {
        try {
          const text = msg.toString('utf-8');
          const data: PerfMessage = JSON.parse(text);

          // 基础校验
          if (!data.serviceId || !data.serviceType || !data.stats) {
            return;
          }

          this.store.update(
            data.serviceId,
            data.serviceType,
            data.timestamp || Date.now(),
            data.stats,
          );
        } catch {
          // JSON 解析失败，静默忽略
        }
      });

      server.on('error', (err) => {
        console.error(`[perfsvr] UDP server error: ${err.message}`);
        server.close();
      });

      server.bind(this.udpPort, () => {
        console.log(`[perfsvr] UDP server listening on port ${this.udpPort}`);
        resolve();
      });
    });
  }

  /**
   * 关闭 UDP 接收器。
   */
  close(): Promise<void> {
    return new Promise<void>((resolve) => {
      if (!this.server) {
        resolve();
        return;
      }
      this.server.close(() => resolve());
    });
  }
}
