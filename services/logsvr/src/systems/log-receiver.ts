import * as dgram from 'dgram';
import { LOG_LEVELS, isLogLevel } from '../../../../packages/logger/src';
import type { LogLevel } from '../../../../packages/logger/src';
import type { LogWriter } from './log-writer';

/**
 * Parses a pipe-delimited log message to extract level and processName.
 * Format: `<timestamp>|<level>|<processName>|<rest...>`
 * Returns null if the format is invalid.
 */
function parseMessage(line: string): { level: string; processName: string } | null {
  const firstPipe = line.indexOf('|');
  if (firstPipe === -1) return null;
  const secondPipe = line.indexOf('|', firstPipe + 1);
  if (secondPipe === -1) return null;
  const thirdPipe = line.indexOf('|', secondPipe + 1);

  const level = line.substring(firstPipe + 1, secondPipe);
  const processName = thirdPipe === -1
    ? 'unknown'
    : line.substring(secondPipe + 1, thirdPipe);

  return { level, processName: processName || 'unknown' };
}

export class LogReceiver {
  private readonly udpPort: number;
  private readonly logLevelNum: number;
  private readonly logWriter: LogWriter;
  private server: dgram.Socket | null = null;

  constructor(udpPort: number, logLevel: LogLevel, logWriter: LogWriter) {
    this.udpPort = udpPort;
    this.logLevelNum = LOG_LEVELS[logLevel];
    this.logWriter = logWriter;
  }

  /**
   * Returns true if the given level string passes the configured log-level filter.
   * Unknown levels are let through.
   */
  private shouldLog(levelStr: string): boolean {
    const lower = levelStr.toLowerCase();
    if (!isLogLevel(lower)) return true; // unknown level, let it through
    return LOG_LEVELS[lower] >= this.logLevelNum;
  }

  /**
   * Creates and binds the UDP socket. Resolves once the socket is listening.
   */
  start(): Promise<void> {
    return new Promise<void>((resolve) => {
      const server = dgram.createSocket('udp4');
      this.server = server;

      server.on('message', (msg: Buffer) => {
        const line = msg.toString('utf-8');

        const parsed = parseMessage(line);
        if (!parsed) return;

        if (!this.shouldLog(parsed.level)) return;

        this.logWriter.write(parsed.processName, line);
      });

      server.on('error', (err) => {
        console.error(`[logsvr] Server error: ${err.message}`);
        server.close();
      });

      server.bind(this.udpPort, () => {
        console.log(`[logsvr] UDP server listening on port ${this.udpPort}`);
        resolve();
      });
    });
  }

  /**
   * Closes the UDP socket. Returns a Promise that resolves once the socket is closed.
   */
  close(): Promise<void> {
    return new Promise<void>((resolve) => {
      if (!this.server) {
        resolve();
        return;
      }
      this.server.close(() => resolve());
    });
  }
}
