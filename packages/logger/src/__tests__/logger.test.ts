import { describe, it, expect, vi, afterEach } from 'vitest';
import * as dgram from 'dgram';
import { Logger } from '../logger';

describe('Logger', () => {
  let logger: Logger;

  afterEach(() => {
    if (logger) {
      logger.close();
    }
  });

  it('sends UDP message for level >= filter', async () => {
    const received = new Promise<string>((resolve) => {
      const server = dgram.createSocket('udp4');
      server.on('message', (msg) => {
        resolve(msg.toString());
        server.close();
      });
      server.bind(19900, '127.0.0.1');
    });

    logger = new Logger('test-svc', 'warn', 19900, '127.0.0.1');
    logger.error('test:0', 'something broke');
    logger.flush();

    const msg = await received;
    expect(msg).toContain('ERROR');
    expect(msg).toContain('test-svc');
    expect(msg).toContain('something broke');
  });

  it('does not send UDP message for level < filter', async () => {
    // Use a port that nothing is listening on — if a message arrives, the test would fail
    const spy = vi.fn();
    const server = dgram.createSocket('udp4');
    server.on('message', spy);
    server.bind(19901, '127.0.0.1');

    logger = new Logger('test-svc', 'warn', 19901, '127.0.0.1');
    logger.debug('test:0', 'this should be filtered');
    logger.info('test:0', 'this too');
    logger.flush();

    // Wait a bit to ensure no messages arrive
    await new Promise((r) => setTimeout(r, 150));
    expect(spy).not.toHaveBeenCalled();
    server.close();
  });

  it('formats log line with pipe-delimited fields', async () => {
    const received = new Promise<string>((resolve) => {
      const server = dgram.createSocket('udp4');
      server.on('message', (msg) => {
        resolve(msg.toString());
        server.close();
      });
      server.bind(19902, '127.0.0.1');
    });

    logger = new Logger('my-service', 'debug', 19902, '127.0.0.1');
    logger.info('test:0', 'hello world');
    logger.flush();

    const msg = await received;
    const parts = msg.split('|');
    // Expected format: timestamp|LEVEL|processName|pid|callSite|traceId|spanId|message
    expect(parts.length).toBeGreaterThanOrEqual(8);
    expect(parts[1]).toBe('INFO');
    expect(parts[2]).toBe('my-service');
    expect(parts[parts.length - 1]).toBe('hello world');
  });

  it('batch sends when reaching BATCH_SIZE threshold', async () => {
    const messages: string[] = [];
    const received = new Promise<void>((resolve) => {
      const server = dgram.createSocket('udp4');
      server.on('message', (msg) => {
        messages.push(msg.toString());
        // 100 条日志应在一个 UDP 包中发送
        resolve();
        server.close();
      });
      server.bind(19903, '127.0.0.1');
    });

    logger = new Logger('batch-svc', 'debug', 19903, '127.0.0.1');
    // 写入 100 条日志，应自动触发 flush
    for (let i = 0; i < 100; i++) {
      logger.info('test:0', `msg-${i}`);
    }

    await received;
    // 应收到 1 个 UDP 包，包含 100 条日志（用 \n 分隔）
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
      server.bind(19904, '127.0.0.1');
    });

    logger = new Logger('timer-svc', 'debug', 19904, '127.0.0.1');
    logger.warn('test:0', 'timer-flush-test');
    // 不手动 flush，等待定时器触发（100ms）

    const msg = await received;
    expect(msg).toContain('WARN');
    expect(msg).toContain('timer-flush-test');
  });
});
