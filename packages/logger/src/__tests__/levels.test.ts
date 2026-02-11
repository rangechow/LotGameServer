import { describe, it, expect } from 'vitest';
import { LOG_LEVELS, isLogLevel, shouldLog } from '../levels';

describe('levels', () => {
  describe('LOG_LEVELS', () => {
    it('has correct ordering', () => {
      expect(LOG_LEVELS.debug).toBeLessThan(LOG_LEVELS.info);
      expect(LOG_LEVELS.info).toBeLessThan(LOG_LEVELS.warn);
      expect(LOG_LEVELS.warn).toBeLessThan(LOG_LEVELS.error);
    });
  });

  describe('isLogLevel', () => {
    it('returns true for valid levels', () => {
      expect(isLogLevel('debug')).toBe(true);
      expect(isLogLevel('info')).toBe(true);
      expect(isLogLevel('warn')).toBe(true);
      expect(isLogLevel('error')).toBe(true);
    });

    it('returns false for invalid levels', () => {
      expect(isLogLevel('trace')).toBe(false);
      expect(isLogLevel('WARN')).toBe(false);
      expect(isLogLevel('')).toBe(false);
    });
  });

  describe('shouldLog', () => {
    it('allows same level', () => {
      expect(shouldLog('warn', 'warn')).toBe(true);
    });

    it('allows higher level', () => {
      expect(shouldLog('error', 'warn')).toBe(true);
    });

    it('blocks lower level', () => {
      expect(shouldLog('info', 'warn')).toBe(false);
      expect(shouldLog('debug', 'error')).toBe(false);
    });

    it('debug filter allows everything', () => {
      expect(shouldLog('debug', 'debug')).toBe(true);
      expect(shouldLog('info', 'debug')).toBe(true);
      expect(shouldLog('warn', 'debug')).toBe(true);
      expect(shouldLog('error', 'debug')).toBe(true);
    });
  });
});
