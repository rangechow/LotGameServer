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
    logger.error('something broke');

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
    logger.debug('this should be filtered');
    logger.info('this too');

    // Wait a bit to ensure no messages arrive
    await new Promise((r) => setTimeout(r, 100));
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
    logger.info('hello world');

    const msg = await received;
    const parts = msg.split('|');
    // Expected format: timestamp|LEVEL|processName|pid|callSite|traceId|spanId|message
    expect(parts.length).toBeGreaterThanOrEqual(8);
    expect(parts[1]).toBe('INFO');
    expect(parts[2]).toBe('my-service');
    expect(parts[parts.length - 1]).toBe('hello world');
  });
});
