import * as fs from 'fs';
import * as path from 'path';
import { z } from 'zod';

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}

const ENV_MAP: Record<string, string> = {
  development: 'dev',
  production: 'prod',
  staging: 'staging',
};

function resolveConfigPath(): string {
  // Allow explicit config file path via CONFIG_FILE env
  if (process.env.CONFIG_FILE) {
    return path.resolve(process.cwd(), process.env.CONFIG_FILE);
  }
  const nodeEnv = process.env.NODE_ENV || 'development';
  const envName = ENV_MAP[nodeEnv] || nodeEnv;
  return path.resolve(process.cwd(), 'configs', `${envName}.json`);
}

let cachedRaw: Record<string, unknown> | null = null;

function loadRawConfig(): Record<string, unknown> {
  if (cachedRaw) return cachedRaw;

  const configPath = resolveConfigPath();
  if (!fs.existsSync(configPath)) {
    throw new ConfigError(`Configuration file not found: ${configPath}`);
  }

  const raw = fs.readFileSync(configPath, 'utf-8');
  try {
    cachedRaw = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    throw new ConfigError(`Invalid JSON in configuration file: ${configPath}`);
  }
  return cachedRaw;
}

export function loadConfig<T>(schema: z.ZodType<T>): T {
  const raw = loadRawConfig();
  const result = schema.safeParse(raw);
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `  - ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    throw new ConfigError(`Configuration validation failed:\n${issues}`);
  }
  return result.data;
}

export { z } from 'zod';
