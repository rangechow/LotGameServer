import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as net from 'net';
import { TcpServer } from '../tcp-server';
import { encodeFrame, createHeader } from '../../../protocol/src';
import type { Logger } from '../../../logger/src';

function createMockLogger(): Logger {
  return {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    close: vi.fn(),
  } as unknown as Logger;
}

function waitFor(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

describe('TcpServer', () => {
  let server: TcpServer;
  let port: number;

  beforeEach(async () => {
    port = 19000 + Math.floor(Math.random() * 1000);
    server = new TcpServer({ port, host: '127.0.0.1', logger: createMockLogger() });
  });

  afterEach(async () => {
    server.stop();
    await waitFor(50);
  });

  it('triggers onConnect when a client connects', async () => {
    const connected = new Promise<string>((resolve) => {
      server.onConnect((peerId) => resolve(peerId));
    });

    server.start();
    await waitFor(50);

    const client = net.createConnection({ host: '127.0.0.1', port });
    const peerId = await connected;

    expect(peerId).toContain('127.0.0.1');
    client.destroy();
    await waitFor(50);
  });

  it('triggers onDisconnect when a client disconnects', async () => {
    const disconnected = new Promise<string>((resolve) => {
      server.onDisconnect((peerId) => resolve(peerId));
    });

    server.start();
    await waitFor(50);

    const client = net.createConnection({ host: '127.0.0.1', port });
    await waitFor(50);
    client.destroy();

    const peerId = await disconnected;
    expect(peerId).toContain('127.0.0.1');
    await waitFor(50);
  });

  it('dispatches frame to registered handler', async () => {
    const handled = new Promise<{ msgType: number; payload: string }>((resolve) => {
      server.register(0x0100, async (header, payload) => {
        resolve({ msgType: header.msgType, payload: payload.toString() });
      });
    });

    server.start();
    await waitFor(50);

    const client = net.createConnection({ host: '127.0.0.1', port });
    await new Promise<void>((resolve) => client.on('connect', resolve));

    const header = createHeader({ msgType: 0x0100, bodyLen: 0 });
    const frame = encodeFrame(header, Buffer.from('test'));
    client.write(frame);

    const result = await handled;
    expect(result.msgType).toBe(0x0100);
    expect(result.payload).toBe('test');

    client.destroy();
    await waitFor(50);
  });
});
