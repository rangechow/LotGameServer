import type { Logger } from '../../../../packages/logger/src';

export class RandomValueSystem {
  private currentValue: number;
  private timer: ReturnType<typeof setInterval> | null = null;
  private logger: Logger;

  constructor(logger: Logger) {
    this.logger = logger;
    this.currentValue = this.generateValue();
    logger.info(`RandomValueSystem initialized with value=${this.currentValue}`);
  }

  start(): void {
    const logger = this.logger;
    this.timer = setInterval(() => {
      this.currentValue = this.generateValue();
      logger.info(`RandomValueSystem updated value=${this.currentValue}`);
    }, 60_000);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  getValue(): number {
    return this.currentValue;
  }

  private generateValue(): number {
    return Math.floor(Math.random() * 100) + 1;
  }
}
