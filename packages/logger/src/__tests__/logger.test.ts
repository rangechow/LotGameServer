import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import * as dgram from 'dgram';
import { Logger, initLogger } from '../logger';

describe('Logger', () => {
  let logger: Logger;

  afterEach(() => {
    if (logger) {
      logger.close();
    }
  });

  describe('新 API（无 callsite 参数）', () => {
    it('自动获取调用位置', async () => {
      const received = new Promise<string>((resolve) => {
        const server = dgram.createSocket('udp4');
        server.on('message', (msg) => {
          resolve(msg.toString());
          server.close();
        });
        server.bind(19900, '127.0.0.1');
      });

      logger = new Logger('test-svc', 'debug', 19900, '127.0.0.1');
      logger.info('hello world');
      logger.flush();

      const msg = await received;
      // 应包含调用位置（自动获取）
      expect(msg).toContain('INFO');
      expect(msg).toContain('test-svc');
      expect(msg).toContain('hello world');
      // 验证 callsite 格式（filename:line）
      const parts = msg.split('|');
      expect(parts[4]).toMatch(/^.+:\d+$/);
    });

    it('sends UDP message for level >= filter', async () => {
      const received = new Promise<string>((resolve) => {
        const server = dgram.createSocket('udp4');
        server.on('message', (msg) => {
          resolve(msg.toString());
          server.close();
        });
        server.bind(19901, '127.0.0.1');
      });

      logger = new Logger('test-svc', 'warn', 19901, '127.0.0.1');
      logger.error('something broke');
      logger.flush();

      const msg = await received;
      expect(msg).toContain('ERROR');
      expect(msg).toContain('test-svc');
      expect(msg).toContain('something broke');
    });

    it('does not send UDP message for level < filter', async () => {
      const spy = vi.fn();
      const server = dgram.createSocket('udp4');
      server.on('message', spy);
      server.bind(19902, '127.0.0.1');

      logger = new Logger('test-svc', 'warn', 19902, '127.0.0.1');
      logger.debug('this should be filtered');
      logger.info('this too');
      logger.flush();

      await new Promise((r) => setTimeout(r, 150));
      expect(spy).not.toHaveBeenCalled();
      server.close();
    });
  });

  describe('向后兼容（旧 API）', () => {
    it('支持传入 callsite 参数', async () => {
      const received = new Promise<string>((resolve) => {
        const server = dgram.createSocket('udp4');
        server.on('message', (msg) => {
          resolve(msg.toString());
          server.close();
        });
        server.bind(19903, '127.0.0.1');
      });

      logger = new Logger('test-svc', 'debug', 19903, '127.0.0.1');
      // 旧方式：传入 callsite
      logger.info('custom.ts:42', 'hello world');
      logger.flush();

      const msg = await received;
      expect(msg).toContain('custom.ts:42');
      expect(msg).toContain('hello world');
    });
  });

  describe('配置化 callsite', () => {
    beforeEach(() => {
      // 重置全局配置
      initLogger({ udpPort: 9200, enableCallsite: true });
    });

    it('enableCallsite=true 时获取调用位置', async () => {
      initLogger({ udpPort: 19904, enableCallsite: true });

      const received = new Promise<string>((resolve) => {
        const server = dgram.createSocket('udp4');
        server.on('message', (msg) => {
          resolve(msg.toString());
          server.close();
        });
        server.bind(19904, '127.0.0.1');
      });

      logger = new Logger('test-svc', 'debug');
      logger.info('test message');
      logger.flush();

      const msg = await received;
      const parts = msg.split('|');
      // 应该有调用位置
      expect(parts[4]).toMatch(/^.+:\d+$/);
    });

    it('enableCallsite=false 时使用 "-" 作为 callsite', async () => {
      initLogger({ udpPort: 19905, enableCallsite: false });

      const received = new Promise<string>((resolve) => {
        const server = dgram.createSocket('udp4');
        server.on('message', (msg) => {
          resolve(msg.toString());
          server.close();
        });
        server.bind(19905, '127.0.0.1');
      });

      logger = new Logger('test-svc', 'debug');
      logger.info('test message');
      logger.flush();

      const msg = await received;
      const parts = msg.split('|');
      // callsite 应该是 "-"
      expect(parts[4]).toBe('-');
    });
  });

  describe('日志格式', () => {
    it('formats log line with pipe-delimited fields', async () => {
      const received = new Promise<string>((resolve) => {
        const server = dgram.createSocket('udp4');
        server.on('message', (msg) => {
          resolve(msg.toString());
          server.close();
        });
        server.bind(19906, '127.0.0.1');
      });

      logger = new Logger('my-service', 'debug', 19906, '127.0.0.1');
      logger.info('hello world');
      logger.flush();

      const msg = await received;
      const parts = msg.split('|');
      // Expected format: timestamp|LEVEL|processName|pid|callSite|traceId|spanId|message
      expect(parts.length).toBeGreaterThanOrEqual(8);
      expect(parts[1]).toBe('INFO');
      expect(parts[2]).toBe('my-service');
      expect(parts[parts.length - 1]).toBe('hello world');
    });
  });

  describe('批量发送', () => {
    it('batch sends when reaching BATCH_SIZE threshold', async () => {
      const messages: string[] = [];
      const received = new Promise<void>((resolve) => {
        const server = dgram.createSocket('udp4');
        server.on('message', (msg) => {
          messages.push(msg.toString());
          resolve();
          server.close();
        });
        server.bind(19907, '127.0.0.1');
      });

      logger = new Logger('batch-svc', 'debug', 19907, '127.0.0.1');
      for (let i = 0; i < 100; i++) {
        logger.info(`msg-${i}`);
      }

      await received;
      expect(messages.length).toBe(1);
      const lines = messages[0].split('\n');
      expect(lines.length).toBe(100);
      expect(lines[0]).toContain('msg-0');
      expect(lines[99]).toContain('msg-99');
    });

    it('auto flushes on timer interval', async () => {
      const received = new Promise<string>((resolve) => {
        const server = dgram.createSocket('udp4');
        server.on('message', (msg) => {
          resolve(msg.toString());
          server.close();
        });
        server.bind(19908, '127.0.0.1');
      });

      logger = new Logger('timer-svc', 'debug', 19908, '127.0.0.1');
      logger.warn('timer-flush-test');

      const msg = await received;
      expect(msg).toContain('WARN');
      expect(msg).toContain('timer-flush-test');
    });
  });
});
