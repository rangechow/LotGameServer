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
    if (this.socket && !this.socket.destroyed) {
      this.socket.write(encodeFrame(header, payload));
    } else {
this.options.logger.warn(__LOGSITE__, 'Cannot send, TCP not connected');
    }
  }

  /** Write a pre-encoded frame buffer directly to the socket. */
  writeRaw(frame: Buffer): void {
    if (this.socket && !this.socket.destroyed) {
      this.socket.write(frame);
    } else {
this.options.logger.warn(__LOGSITE__, 'Cannot send raw, TCP not connected');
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
logger.info(__LOGSITE__, `Connecting to ${host}:${port}...`);

    this.socket = net.createConnection({ host, port });

    const sendFrame = (frame: Buffer): void => {
      if (this.socket && !this.socket.destroyed) {
        this.socket.write(frame);
      }
    };

    const decoder = new FrameDecoder(
      (header, payload) => {
        this.dispatch(header, payload, sendFrame).catch((err) => {
          logger.error(__LOGSITE__, `Dispatch error: ${err instanceof Error ? err.message : err}`);
        });
      },
      (err) => {
logger.error(__LOGSITE__, `Frame decode error: ${err.message}`);
        this.socket?.destroy();
      },
    );

    this.socket.on('connect', () => {
logger.info(__LOGSITE__, `Connected to ${host}:${port}`);
      this.reconnectDelay = initialDelay;
      for (const cb of this.connectCallbacks) {
        cb();
      }
    });

    this.socket.on('data', (chunk: Buffer) => {
      decoder.feed(chunk);
    });

    this.socket.on('close', () => {
logger.warn(__LOGSITE__, `TCP connection to ${host}:${port} closed`);
      this.socket = null;

      for (const cb of this.disconnectCallbacks) {
        cb();
      }

      if (!this.stopped) {
logger.info(__LOGSITE__, `Reconnecting in ${this.reconnectDelay}ms...`);
        setTimeout(() => {
          this.reconnectDelay = Math.min(this.reconnectDelay * 2, maxDelay);
          this.connect();
        }, this.reconnectDelay);
      }
    });

    this.socket.on('error', (err) => {
logger.error(__LOGSITE__, `TCP error: ${err.message}`);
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
    const handle = this.handlers.get(header.msgType);
    if (!handle) {
this.options.logger.warn(__LOGSITE__, `No handler for msgType 0x${header.msgType.toString(16).padStart(4, '0')}`);
      return;
    }

    const ctx = createHandlerContext(header, this.options.logger, sendFrame);
    try {
      await handle(header, payload, ctx);
    } catch (err) {
this.options.logger.error(__LOGSITE__, `Handler error for msgType 0x${header.msgType.toString(16).padStart(4, '0')}: ${err instanceof Error ? err.message : err}`);
    }
  }
}
