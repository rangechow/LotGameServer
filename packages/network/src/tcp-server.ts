import * as net from 'net';
import {
  Header,
  FrameDecoder,
  encodeFrame,
  createHandlerContext,
} from '../../../packages/protocol/src';
import type { MessageHandler } from '../../../packages/protocol/src';
import type { Logger } from '../../../packages/logger/src';

export interface TcpServerOptions {
  port: number;
  host?: string;
  logger: Logger;
}

interface PeerConnection {
  socket: net.Socket;
  decoder: FrameDecoder;
}

export class TcpServer {
  private server: net.Server | null = null;
  private peers = new Map<string, PeerConnection>();
  private handlers = new Map<number, MessageHandler['handle']>();
  private connectCallbacks: Array<(peerId: string) => void> = [];
  private disconnectCallbacks: Array<(peerId: string) => void> = [];
  private options: TcpServerOptions;

  constructor(options: TcpServerOptions) {
    this.options = options;
  }

  register(msgType: number, handle: MessageHandler['handle']): void {
    this.handlers.set(msgType, handle);
  }

  sendFrame(peerId: string, header: Header, payload: Buffer): void {
    const peer = this.peers.get(peerId);
    if (peer && !peer.socket.destroyed) {
      peer.socket.write(encodeFrame(header, payload));
    } else {
this.options.logger.warn(__LOGSITE__, `Cannot send to peer ${peerId}, not connected`);
    }
  }

  disconnectPeer(peerId: string): void {
    const peer = this.peers.get(peerId);
    if (peer) {
      peer.socket.destroy();
      // The 'close' event on the socket will handle cleanup (peers.delete + disconnect callbacks)
    }
  }

  onConnect(cb: (peerId: string) => void): void {
    this.connectCallbacks.push(cb);
  }

  onDisconnect(cb: (peerId: string) => void): void {
    this.disconnectCallbacks.push(cb);
  }

  start(): void {
    const { port, host, logger } = this.options;

    this.server = net.createServer((socket) => {
      const peerId = `${socket.remoteAddress}:${socket.remotePort}`;
logger.info(__LOGSITE__, `Peer connected: ${peerId}`);

      // Create a sendFrame function bound to this peer's socket
      const peerSendFrame = (frame: Buffer): void => {
        if (!socket.destroyed) {
          socket.write(frame);
        }
      };

      const decoder = new FrameDecoder(
        (header, payload) => {
          this.dispatch(header, payload, peerSendFrame, peerId).catch((err) => {
            logger.error(__LOGSITE__, `Dispatch error from ${peerId}: ${err instanceof Error ? err.message : err}`);
          });
        },
        (err) => {
logger.error(__LOGSITE__, `Frame decode error from ${peerId}: ${err.message}`);
          socket.destroy();
        },
      );

      this.peers.set(peerId, { socket, decoder });

      for (const cb of this.connectCallbacks) {
        cb(peerId);
      }

      socket.on('data', (chunk: Buffer) => {
        decoder.feed(chunk);
      });

      socket.on('close', () => {
logger.info(__LOGSITE__, `Peer disconnected: ${peerId}`);
        this.peers.delete(peerId);
        for (const cb of this.disconnectCallbacks) {
          cb(peerId);
        }
      });

      socket.on('error', (err) => {
logger.error(__LOGSITE__, `Peer ${peerId} socket error: ${err.message}`);
      });
    });

    this.server.listen(port, host, () => {
logger.info(__LOGSITE__, `TcpServer listening on port ${port}`);
    });
  }

  stop(): void {
    for (const [, peer] of this.peers) {
      peer.socket.destroy();
    }
    this.peers.clear();
    if (this.server) {
      this.server.close();
      this.server = null;
    }
  }

  private async dispatch(header: Header, payload: Buffer, sendFrame: (frame: Buffer) => void, peerId: string): Promise<void> {
    const handle = this.handlers.get(header.msgType);
    if (!handle) {
this.options.logger.warn(__LOGSITE__, `No handler for msgType 0x${header.msgType.toString(16).padStart(4, '0')}`);
      return;
    }

    const ctx = createHandlerContext(header, this.options.logger, sendFrame);
    ctx.peerId = peerId;
    try {
      await handle(header, payload, ctx);
    } catch (err) {
this.options.logger.error(__LOGSITE__, `Handler error for msgType 0x${header.msgType.toString(16).padStart(4, '0')}: ${err instanceof Error ? err.message : err}`);
    }
  }
}
