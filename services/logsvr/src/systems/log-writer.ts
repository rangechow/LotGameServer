import * as fs from 'fs';
import * as path from 'path';

function getHourStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const h = String(now.getHours()).padStart(2, '0');
  return `${y}${m}${d}${h}`;
}

export class LogWriter {
  private readonly logDir: string;
  private readonly streams = new Map<string, fs.WriteStream>();

  constructor(logDir: string) {
    this.logDir = logDir;
  }

  /**
   * Gets or creates a WriteStream for the given processName and current hour.
   * When the hour changes, closes old streams for the same processName.
   */
  private getWriteStream(processName: string): fs.WriteStream {
    const hourStr = getHourStr();
    const key = `${processName}-${hourStr}`;

    const existing = this.streams.get(key);
    if (existing) return existing;

    // Close streams from previous hours for this processName
    for (const [k, s] of this.streams) {
      if (k.startsWith(`${processName}-`) && k !== key) {
        s.end();
        this.streams.delete(k);
      }
    }

    const filePath = path.join(this.logDir, `${key}.log`);
    const stream = fs.createWriteStream(filePath, { flags: 'a' });
    this.streams.set(key, stream);
    return stream;
  }

  /**
   * Writes a log line to the per-process file and stdout.
   */
  write(processName: string, line: string): void {
    const stream = this.getWriteStream(processName);
    stream.write(line + '\n');
    process.stdout.write(line + '\n');
  }

  /**
   * Closes all open WriteStreams. Returns a Promise that resolves
   * when every stream has been flushed and closed.
   */
  close(): Promise<void> {
    const promises: Promise<void>[] = [];
    for (const [, stream] of this.streams) {
      promises.push(new Promise<void>((resolve) => {
        stream.end(() => resolve());
      }));
    }
    return Promise.all(promises).then(() => {});
  }
}
