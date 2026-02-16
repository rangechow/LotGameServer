export interface LifecycleLogger {
  info(callsite: string, msg: string): void;
  warn(callsite: string, msg: string): void;
  error(callsite: string, msg: string): void;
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
    const onSignal = (signal: string) => {
      if (this.shuttingDown) {
this.logger.warn(__LOGSITE__, `Received ${signal} during shutdown, forcing exit`);
        process.exit(1);
      }
this.logger.info(__LOGSITE__, `Received ${signal}, starting graceful shutdown...`);
      this.shutdown(0);
    };

    process.on('SIGTERM', () => onSignal('SIGTERM'));
    process.on('SIGINT', () => onSignal('SIGINT'));

    process.on('uncaughtException', (err) => {
this.logger.error(__LOGSITE__, `Uncaught exception: ${err.message}\n${err.stack ?? ''}`);
      if (this.shuttingDown) {
        process.exit(1);
      }
      this.shutdown(1);
    });

    process.on('unhandledRejection', (reason) => {
      const msg = reason instanceof Error ? `${reason.message}\n${reason.stack ?? ''}` : String(reason);
this.logger.error(__LOGSITE__, `Unhandled rejection: ${msg}`);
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

    const timer = setTimeout(() => {
this.logger.warn(__LOGSITE__, `Shutdown timed out after ${this.timeoutMs}ms, forcing exit`);
      process.exit(1);
    }, this.timeoutMs);
    timer.unref();

    this.runHooks(exitCode);
  }

  private async runHooks(exitCode: number): Promise<void> {
    const reversed = [...this.hooks].reverse();
this.logger.info(__LOGSITE__, `Running ${reversed.length} shutdown hooks...`);

    for (const hook of reversed) {
      try {
this.logger.info(__LOGSITE__, `Shutdown hook: ${hook.name}`);
        await hook.fn();
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
this.logger.error(__LOGSITE__, `Shutdown hook '${hook.name}' failed: ${msg}`);
      }
    }

this.logger.info(__LOGSITE__, 'Shutdown complete');
    process.exit(exitCode);
  }
}
