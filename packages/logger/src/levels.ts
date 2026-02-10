export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export const LOG_LEVELS: Record<LogLevel, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
};

export function isLogLevel(value: string): value is LogLevel {
  return value in LOG_LEVELS;
}

export function shouldLog(msgLevel: LogLevel, filterLevel: LogLevel): boolean {
  return LOG_LEVELS[msgLevel] >= LOG_LEVELS[filterLevel];
}
