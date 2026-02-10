import * as dgram from 'dgram';
import * as path from 'path';
import { getTraceContext } from './trace';
import { LogLevel, LOG_LEVELS } from './levels';

export { LogLevel } from './levels';

let globalUdpPort = 9200;
let globalUdpHost = '127.0.0.1';

export interface LoggerConfig {
  udpPort: number;
  udpHost?: string;
}

export function initLogger(config: LoggerConfig): void {
  globalUdpPort = config.udpPort;
  if (config.udpHost) {
    globalUdpHost = config.udpHost;
  }
}

export class Logger {
  private processName: string;
  private level: LogLevel;
  private udpPort: number;
  private udpHost: string;
  private socket: dgram.Socket;

  constructor(processName: string, level: LogLevel = 'debug', udpPort?: number, udpHost?: string) {
    this.processName = processName;
    this.level = level;
    this.udpPort = udpPort ?? globalUdpPort;
    this.udpHost = udpHost ?? globalUdpHost;
    this.socket = dgram.createSocket('udp4');
    this.socket.unref();
  }

  debug(msg: string): void {
    this.log('debug', msg);
  }

  info(msg: string): void {
    this.log('info', msg);
  }

  warn(msg: string): void {
    this.log('warn', msg);
  }

  error(msg: string): void {
    this.log('error', msg);
  }

  private log(level: LogLevel, msg: string): void {
    if (LOG_LEVELS[level] < LOG_LEVELS[this.level]) {
      return;
    }

    const now = new Date().toISOString();
    const pid = process.pid;
    const { traceId, spanId } = getTraceContext();
    const callSite = this.getCallSite();
    const levelStr = level.toUpperCase();

    const line = `${now}|${levelStr}|${this.processName}|${pid}|${callSite}|${traceId}|${spanId}|${msg}`;

    const buf = Buffer.from(line, 'utf-8');
    this.socket.send(buf, 0, buf.length, this.udpPort, this.udpHost, () => {
      // fire-and-forget, ignore errors
    });
  }

  private getCallSite(): string {
    const orig = Error.prepareStackTrace;
    Error.prepareStackTrace = (_err, stack) => stack;
    const err = new Error();
    const stack = err.stack as unknown as NodeJS.CallSite[];
    Error.prepareStackTrace = orig;

    // stack[0] = getCallSite, stack[1] = log, stack[2] = debug/info/warn/error, stack[3] = caller
    const site = stack[3];
    if (!site) return '-:-';

    const file = site.getFileName() || '-';
    const line = site.getLineNumber() || 0;
    const basename = path.basename(file);
    return `${basename}:${line}`;
  }

  close(): void {
    this.socket.close();
  }
}

export function createLogger(processName: string, level: LogLevel = 'debug'): Logger {
  return new Logger(processName, level);
}
