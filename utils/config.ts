import * as fs from 'fs';
import * as path from 'path';

export interface AppConfig {
  gateway: {
    wsPort: number;
  };
  lobby: {
    tcpHost: string;
    tcpPort: number;
  };
}

const ENV_MAP: Record<string, string> = {
  development: 'dev',
  production: 'prod',
  staging: 'staging',
};

export function loadConfig(): AppConfig {
  const nodeEnv = process.env.NODE_ENV || 'development';
  const envName = ENV_MAP[nodeEnv] || nodeEnv;
  const configPath = path.resolve(process.cwd(), 'configs', `${envName}.json`);

  if (!fs.existsSync(configPath)) {
    console.error(`[config] Configuration file not found: ${configPath}`);
    process.exit(1);
  }

  const raw = fs.readFileSync(configPath, 'utf-8');
  return JSON.parse(raw) as AppConfig;
}
