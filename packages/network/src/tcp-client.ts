import * as net from 'net';
import {
  Header,
  FrameDecoder,
  encodeFrame,
  createHandlerContext,
} from '../../../packages/protocol/src';
import type { MessageHandler } from '../../../packages/protocol/src';
import type { Logger } from '../../../packages/logger/src';

export interface TcpClientOptions {
  host: string;
  port: number;
  logger: Logger;
  reconnect?: {
    initialDelay?: number;
    maxDelay?: number;
  };
}

export class TcpClient {
  private socket: net.Socket | null = null;
  private handlers = new Map<number, MessageHandler['handle']>();
  private connectCallbacks: Array<() => void> = [];
  private disconnectCallbacks: Array<() => void> = [];
  private options: TcpClientOptions;
  private reconnectDelay: number;
  private stopped = false;

  constructor(options: TcpClientOptions) {
    this.options = options;
    this.reconnectDelay = options.reconnect?.initialDelay ?? 1000;
  }

  register(msgType: number, handle: MessageHandler['handle']): void {
    this.handlers.set(msgType, handle);
  }

  sendFrame(header: Header, payload: Buffer): void {
    const { logger } = this.options;
    if (this.socket && !this.socket.destroyed) {
      this.socket.write(encodeFrame(header, payload));
    } else {
      logger.warn('Cannot send, TCP not connected');
    }
  }

  /** Write a pre-encoded frame buffer directly to the socket. */
  writeRaw(frame: Buffer): void {
    const { logger } = this.options;
    if (this.socket && !this.socket.destroyed) {
      this.socket.write(frame);
    } else {
      logger.warn('Cannot send raw, TCP not connected');
    }
  }

  onConnect(cb: () => void): void {
    this.connectCallbacks.push(cb);
  }

  onDisconnect(cb: () => void): void {
    this.disconnectCallbacks.push(cb);
  }

  connect(): void {
    const { host, port, logger } = this.options;
    const initialDelay = this.options.reconnect?.initialDelay ?? 1000;
    const maxDelay = this.options.reconnect?.maxDelay ?? 30000;

    this.stopped = false;
    logger.info(`Connecting to ${host}:${port}...`);

    this.socket = net.createConnection({ host, port });

    const sendFrame = (frame: Buffer): void => {
      if (this.socket && !this.socket.destroyed) {
        this.socket.write(frame);
      }
    };

    const decoder = new FrameDecoder(
      (header, payload) => {
        this.dispatch(header, payload, sendFrame).catch((err) => {
          logger.error(`Dispatch error: ${err instanceof Error ? err.message : err}`);
        });
      },
      (err) => {
        logger.error(`Frame decode error: ${err.message}`);
        this.socket?.destroy();
      },
    );

    this.socket.on('connect', () => {
      logger.info(`Connected to ${host}:${port}`);
      this.reconnectDelay = initialDelay;
      for (const cb of this.connectCallbacks) {
        cb();
      }
    });

    this.socket.on('data', (chunk: Buffer) => {
      decoder.feed(chunk);
    });

    this.socket.on('close', () => {
      logger.warn(`TCP connection to ${host}:${port} closed`);
      this.socket = null;

      for (const cb of this.disconnectCallbacks) {
        cb();
      }

      if (!this.stopped) {
        logger.info(`Reconnecting in ${this.reconnectDelay}ms...`);
        setTimeout(() => {
          this.reconnectDelay = Math.min(this.reconnectDelay * 2, maxDelay);
          this.connect();
        }, this.reconnectDelay);
      }
    });

    this.socket.on('error', (err) => {
      logger.error(`TCP error: ${err.message}`);
    });
  }

  disconnect(): void {
    this.stopped = true;
    if (this.socket) {
      this.socket.destroy();
      this.socket = null;
    }
  }

  private async dispatch(header: Header, payload: Buffer, sendFrame: (frame: Buffer) => void): Promise<void> {
    const { logger } = this.options;
    const handle = this.handlers.get(header.msgType);
    if (!handle) {
      logger.warn(`No handler for msgType 0x${header.msgType.toString(16).padStart(4, '0')}`);
      return;
    }

    const ctx = createHandlerContext(header, logger, sendFrame);
    try {
      await handle(header, payload, ctx);
    } catch (err) {
      logger.error(`Handler error for msgType 0x${header.msgType.toString(16).padStart(4, '0')}: ${err instanceof Error ? err.message : err}`);
    }
  }
}
