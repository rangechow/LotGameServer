import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as net from 'net';
import { TcpClient } from '../tcp-client';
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

describe('TcpClient', () => {
  let tcpServer: net.Server;
  let port: number;

  beforeEach(async () => {
    port = 19500 + Math.floor(Math.random() * 500);
    tcpServer = net.createServer();
    await new Promise<void>((resolve) => tcpServer.listen(port, '127.0.0.1', resolve));
  });

  afterEach(async () => {
    tcpServer.close();
    await waitFor(50);
  });

  it('triggers onConnect when connected', async () => {
    const client = new TcpClient({
      host: '127.0.0.1',
      port,
      logger: createMockLogger(),
      reconnect: { initialDelay: 100, maxDelay: 200 },
    });

    const connected = new Promise<void>((resolve) => {
      client.onConnect(() => resolve());
    });

    client.connect();
    await connected;
    client.disconnect();
    await waitFor(50);
  });

  it('triggers onDisconnect when server closes connection', async () => {
    // Accept and immediately destroy
    tcpServer.on('connection', (socket) => {
      setTimeout(() => socket.destroy(), 50);
    });

    const client = new TcpClient({
      host: '127.0.0.1',
      port,
      logger: createMockLogger(),
      reconnect: { initialDelay: 5000, maxDelay: 5000 },
    });

    const disconnected = new Promise<void>((resolve) => {
      client.onDisconnect(() => resolve());
    });

    client.connect();
    await disconnected;
    client.disconnect();
    await waitFor(50);
  });

  it('does not reconnect after disconnect()', async () => {
    const logger = createMockLogger();
    const client = new TcpClient({
      host: '127.0.0.1',
      port,
      logger,
      reconnect: { initialDelay: 50, maxDelay: 50 },
    });

    const connected = new Promise<void>((resolve) => {
      client.onConnect(() => resolve());
    });

    client.connect();
    await connected;
    client.disconnect();

    // Wait long enough that a reconnect would have happened
    await waitFor(200);

    // The logger should not have logged a reconnect attempt after disconnect
    const infoCalls = (logger.info as ReturnType<typeof vi.fn>).mock.calls.map(c => c[0]);
    const reconnectMsgs = infoCalls.filter((m: string) => m.includes('Reconnecting'));
    expect(reconnectMsgs).toHaveLength(0);
  });

  it('dispatches received frame to registered handler', async () => {
    let serverSocket: net.Socket | null = null;
    tcpServer.on('connection', (socket) => {
      serverSocket = socket;
    });

    const client = new TcpClient({
      host: '127.0.0.1',
      port,
      logger: createMockLogger(),
    });

    const handled = new Promise<{ msgType: number; payload: string }>((resolve) => {
      client.register(0x0101, async (header, payload) => {
        resolve({ msgType: header.msgType, payload: payload.toString() });
      });
    });

    client.connect();
    await waitFor(100);

    // Server sends a frame to the client
    const header = createHeader({ msgType: 0x0101, bodyLen: 0 });
    const frame = encodeFrame(header, Buffer.from('response'));
    serverSocket!.write(frame);

    const result = await handled;
    expect(result.msgType).toBe(0x0101);
    expect(result.payload).toBe('response');

    client.disconnect();
    await waitFor(50);
  });
});
