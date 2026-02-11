import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

// We need to test loadConfig which reads from the filesystem and uses caching.
// We'll mock fs and use a temp directory approach.

describe('loadConfig', () => {
  let tmpDir: string;
  let origCwd: string;
  let origEnv: string | undefined;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'config-test-'));
    fs.mkdirSync(path.join(tmpDir, 'configs'));
    origCwd = process.cwd();
    origEnv = process.env.NODE_ENV;
    process.chdir(tmpDir);
    process.env.NODE_ENV = 'development';
  });

  afterEach(() => {
    process.chdir(origCwd);
    if (origEnv !== undefined) {
      process.env.NODE_ENV = origEnv;
    } else {
      delete process.env.NODE_ENV;
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
    // Clear the cached config so each test is isolated
    vi.resetModules();
  });

  it('loads and validates a valid config', async () => {
    const configData = { gateway: { wsPort: 9001 } };
    fs.writeFileSync(path.join(tmpDir, 'configs', 'dev.json'), JSON.stringify(configData));

    // Dynamic import to get fresh module (cache cleared by resetModules)
    const { loadConfig, z } = await import('../index');
    const schema = z.object({
      gateway: z.object({ wsPort: z.number() }),
    });

    const result = loadConfig(schema);
    expect(result.gateway.wsPort).toBe(9001);
  });

  it('throws ConfigError on missing config file', async () => {
    // No config file written
    const { loadConfig, z } = await import('../index');
    const schema = z.object({ foo: z.string() });

    expect(() => loadConfig(schema)).toThrow('Configuration file not found');
  });

  it('throws ConfigError on invalid JSON', async () => {
    fs.writeFileSync(path.join(tmpDir, 'configs', 'dev.json'), '{bad json');

    const { loadConfig, z } = await import('../index');
    const schema = z.object({});

    expect(() => loadConfig(schema)).toThrow('Invalid JSON');
  });

  it('throws ConfigError on schema validation failure', async () => {
    const configData = { gateway: { wsPort: 'not-a-number' } };
    fs.writeFileSync(path.join(tmpDir, 'configs', 'dev.json'), JSON.stringify(configData));

    const { loadConfig, z } = await import('../index');
    const schema = z.object({
      gateway: z.object({ wsPort: z.number() }),
    });

    expect(() => loadConfig(schema)).toThrow('Configuration validation failed');
  });
});
