import { AsyncLocalStorage } from 'async_hooks';

export interface TraceContext {
  traceId: string;
  spanId: string;
}

const traceStorage = new AsyncLocalStorage<TraceContext>();

export function runWithTrace<T>(traceId: string, spanId: string, fn: () => T): T {
  return traceStorage.run({ traceId, spanId }, fn);
}

export function getTraceContext(): TraceContext {
  return traceStorage.getStore() ?? { traceId: '-', spanId: '-' };
}

/**
 * 从 Error.stack 中解析调用位置
 * @param skipFrames 跳过的栈帧数量（默认 2：getCallsite 本身 + Logger.log）
 * @returns 格式如 "filename.ts:42" 或 "-"（解析失败时）
 */
export function getCallsite(skipFrames = 2): string {
  // 使用 Error.stack 获取调用栈
  const stack = new Error().stack;
  if (!stack) {
    return '-';
  }

  const lines = stack.split('\n');
  // 栈结构通常是：
  // 0: Error
  // 1: getCallsite
  // 2: Logger.log / debug / info / etc.
  // 3+: 实际调用位置
  const targetLine = skipFrames + 1;
  if (lines.length <= targetLine) {
    return '-';
  }

  const line = lines[targetLine];
  // 匹配格式: "    at Object.<anonymous> (/path/to/file.ts:42:10)" 或类似
  // 或 Node.js 格式: "    at file:///path/to/file.ts:42:10"
  const match = line.match(/\(?(.+?):(\d+)(?::\d+)?\)?$/);
  if (!match) {
    return '-';
  }

  const filePath = match[1];
  const lineNumber = match[2];

  // 提取文件名（不含路径）
  const fileName = filePath.split('/').pop() ?? filePath;
  return `${fileName}:${lineNumber}`;
}
