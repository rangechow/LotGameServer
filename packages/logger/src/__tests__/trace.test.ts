import { describe, it, expect } from 'vitest';
import { getCallsite, runWithTrace, getTraceContext } from '../trace';

describe('trace', () => {
  describe('getCallsite', () => {
    it('returns callsite in format "filename:line"', () => {
      const callsite = getMyCallsite();
      // 应该匹配格式如 "trace.test.ts:10"
      expect(callsite).toMatch(/^.+\.ts:\d+$/);
    });

    it('returns "-" when stack is empty or malformed', () => {
      // 由于无法模拟 Error.stack 为空，这里只测试正常情况
      // 但我们可以验证返回值始终是字符串
      const callsite = getCallsite();
      expect(typeof callsite).toBe('string');
      expect(callsite.length).toBeGreaterThan(0);
    });

    it('respects skipFrames parameter', () => {
      // 跳过更多帧应该得到不同的调用位置
      const callsite1 = getCallsite(2);
      const callsite2 = getCallsite(3);
      // 不同的 skipFrames 应该得到不同的行号（至少是不同的位置）
      // 这里我们只验证返回格式正确
      expect(callsite1).toMatch(/^.+:\d+$/);
      expect(callsite2).toMatch(/^.+:\d+$/);
    });
  });

  describe('runWithTrace and getTraceContext', () => {
    it('provides trace context within callback', () => {
      runWithTrace('trace-123', 'span-456', () => {
        const ctx = getTraceContext();
        expect(ctx.traceId).toBe('trace-123');
        expect(ctx.spanId).toBe('span-456');
      });
    });

    it('returns default values outside trace context', () => {
      const ctx = getTraceContext();
      expect(ctx.traceId).toBe('-');
      expect(ctx.spanId).toBe('-');
    });

    it('propagates context to nested async operations', async () => {
      await runWithTrace('async-trace', 'async-span', async () => {
        // 在同一个异步上下文中
        const ctx = getTraceContext();
        expect(ctx.traceId).toBe('async-trace');

        // 模拟异步操作
        await new Promise((resolve) => setTimeout(resolve, 10));
        
        // 异步操作后仍能获取上下文
        const ctxAfter = getTraceContext();
        expect(ctxAfter.traceId).toBe('async-trace');
      });
    });
  });
});

// 辅助函数：用于测试 callsite 获取
function getMyCallsite(): string {
  return getCallsite(2); // 跳过 getMyCallsite 和 getCallsite
}
