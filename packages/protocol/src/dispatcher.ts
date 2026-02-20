import { Header } from './types';
import { MessageHandler, HandlerContext, SendFrameFn, createHandlerContext } from './handler';
import type { Logger } from '../../logger/src';

export class MessageDispatcher {
  private handlers = new Map<number, MessageHandler['handle']>();
  private logger: Logger;
  private sendFrame: SendFrameFn;

  constructor(logger: Logger, sendFrame: SendFrameFn) {
    this.logger = logger;
    this.sendFrame = sendFrame;
  }

  register(msgType: number, handle: MessageHandler['handle']): void {
    this.handlers.set(msgType, handle);
  }

  registerHandler(handler: MessageHandler): void {
    this.register(handler.msgType, handler.handle.bind(handler));
  }

  registerAll(handlers: MessageHandler[]): void {
    for (const h of handlers) {
      this.registerHandler(h);
    }
  }

  async dispatch(header: Header, payload: Buffer): Promise<void> {
    const logger = this.logger;
    const handle = this.handlers.get(header.msgType);
    if (!handle) {
      logger.warn(`No handler for msgType 0x${header.msgType.toString(16).padStart(4, '0')}`);
      return;
    }

    const ctx = createHandlerContext(header, logger, this.sendFrame);
    try {
      await handle(header, payload, ctx);
    } catch (err) {
      logger.error(`Handler error for msgType 0x${header.msgType.toString(16).padStart(4, '0')}: ${err instanceof Error ? err.message : err}`);
    }
  }
}
