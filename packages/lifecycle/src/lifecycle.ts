export interface LifecycleLogger {
  info(msg: string): void;
  warn(msg: string): void;
  error(msg: string): void;
}

export interface LifecycleOptions {
  logger: LifecycleLogger;
  timeoutMs?: number;
}

interface ShutdownHook {
  name: string;
  fn: () => void | Promise<void>;
}

export class Lifecycle {
  private hooks: ShutdownHook[] = [];
  private logger: LifecycleLogger;
  private timeoutMs: number;
  private shuttingDown = false;

  constructor(options: LifecycleOptions) {
    this.logger = options.logger;
    this.timeoutMs = options.timeoutMs ?? 5000;
  }

  onShutdown(name: string, fn: () => void | Promise<void>): void {
    this.hooks.push({ name, fn });
  }

  install(): void {
    const logger = this.logger;
    const onSignal = (signal: string) => {
      if (this.shuttingDown) {
        logger.warn(`Received ${signal} during shutdown, forcing exit`);
        process.exit(1);
      }
      logger.info(`Received ${signal}, starting graceful shutdown...`);
      this.shutdown(0);
    };

    process.on('SIGTERM', () => onSignal('SIGTERM'));
    process.on('SIGINT', () => onSignal('SIGINT'));

    process.on('uncaughtException', (err) => {
      logger.error(`Uncaught exception: ${err.message}\n${err.stack ?? ''}`);
      if (this.shuttingDown) {
        process.exit(1);
      }
      this.shutdown(1);
    });

    process.on('unhandledRejection', (reason) => {
      const msg = reason instanceof Error ? `${reason.message}\n${reason.stack ?? ''}` : String(reason);
      logger.error(`Unhandled rejection: ${msg}`);
      if (this.shuttingDown) {
        process.exit(1);
      }
      this.shutdown(1);
    });
  }

  private shutdown(exitCode: number): void {
    if (this.shuttingDown) {
      return;
    }
    this.shuttingDown = true;

    const logger = this.logger;
    const timer = setTimeout(() => {
      logger.warn(`Shutdown timed out after ${this.timeoutMs}ms, forcing exit`);
      process.exit(1);
    }, this.timeoutMs);
    timer.unref();

    this.runHooks(exitCode);
  }

  private async runHooks(exitCode: number): Promise<void> {
    const logger = this.logger;
    const reversed = [...this.hooks].reverse();
    logger.info(`Running ${reversed.length} shutdown hooks...`);

    for (const hook of reversed) {
      try {
        logger.info(`Shutdown hook: ${hook.name}`);
        await hook.fn();
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        logger.error(`Shutdown hook '${hook.name}' failed: ${msg}`);
      }
    }

    logger.info('Shutdown complete');
    process.exit(exitCode);
  }
}
