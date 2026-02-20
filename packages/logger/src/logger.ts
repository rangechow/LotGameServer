import * as dgram from 'dgram';
import { getTraceContext, getCallsite } from './trace';
import { LogLevel, LOG_LEVELS } from './levels';

export { LogLevel } from './levels';

let globalUdpPort = 9200;
let globalUdpHost = '127.0.0.1';
let globalEnableCallsite = true;

export interface LoggerConfig {
  udpPort: number;
  udpHost?: string;
  /** 是否启用调用位置自动获取，默认 true */
  enableCallsite?: boolean;
}

export function initLogger(config: LoggerConfig): void {
  globalUdpPort = config.udpPort;
  if (config.udpHost) {
    globalUdpHost = config.udpHost;
  }
  if (config.enableCallsite !== undefined) {
    globalEnableCallsite = config.enableCallsite;
  }
}

/** 批量发送配置 */
const BATCH_SIZE = 100;       // 达到 100 条触发发送
const FLUSH_INTERVAL = 100;   // 100ms 定时刷新

/** 复用 Buffer 默认初始容量 64KB，按需自动扩容 */
const INITIAL_BUF_SIZE = 65536;

export class Logger {
  private processName: string;
  private level: LogLevel;
  private udpPort: number;
  private udpHost: string;
  private enableCallsite: boolean;
  private socket: dgram.Socket;

  /** 复用的写入缓冲区 */
  private writeBuf: Buffer;
  /** 当前写入偏移量 */
  private writeOffset: number = 0;
  /** 当前缓冲的日志条数 */
  private pendingCount: number = 0;
  /** 定时刷新计时器 */
  private flushTimer: ReturnType<typeof setInterval> | null = null;

  constructor(processName: string, level: LogLevel = 'debug', udpPort?: number, udpHost?: string) {
    this.processName = processName;
    this.level = level;
    this.udpPort = udpPort ?? globalUdpPort;
    this.udpHost = udpHost ?? globalUdpHost;
    this.enableCallsite = globalEnableCallsite;
    this.socket = dgram.createSocket('udp4');
    this.socket.unref();

    // 初始化复用 Buffer
    this.writeBuf = Buffer.allocUnsafe(INITIAL_BUF_SIZE);

    // 启动定时刷新（100ms）
    this.flushTimer = setInterval(() => {
      this.flush();
    }, FLUSH_INTERVAL);
    // 不阻止进程退出
    if (this.flushTimer.unref) {
      this.flushTimer.unref();
    }
  }

  /**
   * 记录 debug 级别日志
   * @param msgOrCallsite 消息内容，或旧的调用位置参数（向后兼容）
   * @param msg 可选的消息内容（向后兼容时使用）
   */
  debug(msgOrCallsite: string, msg?: string): void {
    this.log('debug', msgOrCallsite, msg);
  }

  /**
   * 记录 info 级别日志
   * @param msgOrCallsite 消息内容，或旧的调用位置参数（向后兼容）
   * @param msg 可选的消息内容（向后兼容时使用）
   */
  info(msgOrCallsite: string, msg?: string): void {
    this.log('info', msgOrCallsite, msg);
  }

  /**
   * 记录 warn 级别日志
   * @param msgOrCallsite 消息内容，或旧的调用位置参数（向后兼容）
   * @param msg 可选的消息内容（向后兼容时使用）
   */
  warn(msgOrCallsite: string, msg?: string): void {
    this.log('warn', msgOrCallsite, msg);
  }

  /**
   * 记录 error 级别日志
   * @param msgOrCallsite 消息内容，或旧的调用位置参数（向后兼容）
   * @param msg 可选的消息内容（向后兼容时使用）
   */
  error(msgOrCallsite: string, msg?: string): void {
    this.log('error', msgOrCallsite, msg);
  }

  private log(level: LogLevel, msgOrCallsite: string, msg?: string): void {
    if (LOG_LEVELS[level] < LOG_LEVELS[this.level]) {
      return;
    }

    // 兼容两种调用方式：
    // 新方式：logger.debug("message")
    // 旧方式：logger.debug("file:line", "message")
    let callsite: string;
    let message: string;
    
    if (msg === undefined) {
      // 新方式：只有一个参数，作为消息
      message = msgOrCallsite;
      // 根据配置决定是否获取调用位置
      callsite = this.enableCallsite ? getCallsite(3) : '-';
    } else {
      // 旧方式：两个参数，第一个是 callsite，第二个是消息
      callsite = msgOrCallsite;
      message = msg;
    }

    const now = new Date().toISOString();
    const pid = process.pid;
    const { traceId, spanId } = getTraceContext();
    const levelStr = level.toUpperCase();

    const line = `${now}|${levelStr}|${this.processName}|${pid}|${callsite}|${traceId}|${spanId}|${message}`;

    // 计算写入所需字节数（行内容 + 换行符）
    const lineByteLen = Buffer.byteLength(line, 'utf-8');
    // 需要额外 1 字节给换行分隔符（非首条才需要）
    const separatorLen = this.writeOffset > 0 ? 1 : 0;
    const needed = lineByteLen + separatorLen;

    // 如果当前 Buffer 不够，扩容
    this.ensureCapacity(needed);

    // 写入换行分隔符（非首条日志前加 \n）
    if (separatorLen > 0) {
      this.writeBuf[this.writeOffset] = 0x0a; // '\n'
      this.writeOffset += 1;
    }

    // 将日志行直接写入复用 Buffer（避免中间 Buffer.from 分配）
    this.writeBuf.write(line, this.writeOffset, lineByteLen, 'utf-8');
    this.writeOffset += lineByteLen;
    this.pendingCount++;

    // 达到批量阈值则立即发送
    if (this.pendingCount >= BATCH_SIZE) {
      this.flush();
    }
  }

  /** 确保 writeBuf 有足够的剩余空间，不足则扩容 */
  private ensureCapacity(needed: number): void {
    const remaining = this.writeBuf.length - this.writeOffset;
    if (remaining >= needed) {
      return;
    }
    // 扩容为当前大小的 2 倍或刚好满足所需，取较大者
    const newSize = Math.max(this.writeBuf.length * 2, this.writeOffset + needed);
    const newBuf = Buffer.allocUnsafe(newSize);
    // 拷贝已有数据
    this.writeBuf.copy(newBuf, 0, 0, this.writeOffset);
    this.writeBuf = newBuf;
  }

  /** 将缓冲的日志批量发送 */
  flush(): void {
    if (this.pendingCount === 0) {
      return;
    }

    // 拷贝出当前数据用于发送（发送是异步的，不能直接引用复用 Buffer）
    const sendBuf = Buffer.allocUnsafe(this.writeOffset);
    this.writeBuf.copy(sendBuf, 0, 0, this.writeOffset);

    // 重置写入状态，立即可接收新日志
    this.writeOffset = 0;
    this.pendingCount = 0;

    // UDP 发送
    this.socket.send(sendBuf, 0, sendBuf.length, this.udpPort, this.udpHost, () => {
      // fire-and-forget, ignore errors
    });
  }

  close(): void {
    // 关闭前先刷出剩余日志
    this.flush();
    if (this.flushTimer) {
      clearInterval(this.flushTimer);
      this.flushTimer = null;
    }
    this.socket.close();
  }
}

export function createLogger(processName: string, level: LogLevel = 'debug'): Logger {
  return new Logger(processName, level);
}
