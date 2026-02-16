/**
 * profiler.ts — 通过 CDP (Chrome DevTools Protocol) 连接 Node.js Inspector
 * 进行 CPU Profiling 并将结果保存为 .cpuprofile 文件（可用火焰图查看）
 *
 * 用法:
 *   npx ts-node scripts/profiler.ts --port 9224 --duration 10 --output perf-data/lobby-1_snapshot.cpuprofile
 *   npx ts-node scripts/profiler.ts --port 9224                # 默认 10s，自动生成文件名
 *
 * 依赖: ws (项目已有)
 */

import WebSocket from 'ws';
import * as fs from 'fs';
import * as path from 'path';

// ============================================================
// 参数解析
// ============================================================

interface ProfilerOptions {
  port: number;
  duration: number;
  output: string;
  serviceName: string;
}

function parseArgs(): ProfilerOptions {
  const args = process.argv.slice(2);
  let port = 9224;
  let duration = 10;
  let output = '';
  let serviceName = '';

  for (let i = 0; i < args.length; i++) {
    switch (args[i]) {
      case '--port':
      case '-p':
        port = parseInt(args[++i], 10);
        break;
      case '--duration':
      case '-d':
        duration = parseInt(args[++i], 10);
        break;
      case '--output':
      case '-o':
        output = args[++i];
        break;
      case '--name':
      case '-n':
        serviceName = args[++i];
        break;
      case '--help':
      case '-h':
        console.log(`
用法: npx ts-node scripts/profiler.ts [选项]

选项:
  -p, --port <port>        Inspector 端口 (默认: 9224)
  -d, --duration <seconds> 采样时长，秒 (默认: 10)
  -o, --output <file>      输出文件路径 (默认: perf-data/<name>_<timestamp>.cpuprofile)
  -n, --name <name>        服务名称 (默认: service)
  -h, --help               显示帮助
`);
        process.exit(0);
    }
  }

  if (!serviceName) {
    serviceName = `service-${port}`;
  }

  if (!output) {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').replace('T', '_').slice(0, 19);
    const perfDir = path.join(process.cwd(), 'perf-data');
    if (!fs.existsSync(perfDir)) {
      fs.mkdirSync(perfDir, { recursive: true });
    }
    output = path.join(perfDir, `${serviceName}_${timestamp}.cpuprofile`);
  }

  return { port, duration, output, serviceName };
}

// ============================================================
// CDP WebSocket 客户端
// ============================================================

class CDPClient {
  private ws: WebSocket;
  private msgId = 0;
  private pending = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void }>();

  constructor(ws: WebSocket) {
    this.ws = ws;
    this.ws.on('message', (data: WebSocket.Data) => {
      try {
        const msg = JSON.parse(data.toString());
        if (msg.id !== undefined && this.pending.has(msg.id)) {
          const { resolve, reject } = this.pending.get(msg.id)!;
          this.pending.delete(msg.id);
          if (msg.error) {
            reject(new Error(`CDP error: ${msg.error.message}`));
          } else {
            resolve(msg.result);
          }
        }
      } catch {
        // 忽略解析错误
      }
    });
  }

  send(method: string, params: Record<string, any> = {}): Promise<any> {
    return new Promise((resolve, reject) => {
      const id = ++this.msgId;
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  close(): void {
    this.ws.close();
  }
}

// ============================================================
// 获取 Inspector WebSocket URL
// ============================================================

async function getWebSocketUrl(port: number): Promise<string> {
  const url = `http://127.0.0.1:${port}/json`;
  const resp = await fetch(url);
  if (!resp.ok) {
    throw new Error(`无法连接 Inspector 端口 ${port}: HTTP ${resp.status}`);
  }
  const targets = (await resp.json()) as Array<{ webSocketDebuggerUrl?: string }>;
  if (!targets || targets.length === 0) {
    throw new Error(`Inspector 端口 ${port} 没有可用的调试目标`);
  }
  const wsUrl = targets[0].webSocketDebuggerUrl;
  if (!wsUrl) {
    throw new Error(`无法获取 WebSocket URL (端口 ${port})`);
  }
  return wsUrl;
}

// ============================================================
// 执行 CPU Profiling
// ============================================================

async function runProfiler(options: ProfilerOptions): Promise<void> {
  const { port, duration, output, serviceName } = options;

  console.log(`[profiler] 服务: ${serviceName}`);
  console.log(`[profiler] Inspector 端口: ${port}`);
  console.log(`[profiler] 采样时长: ${duration}s`);
  console.log(`[profiler] 输出文件: ${output}`);
  console.log('');

  // 1. 获取 WebSocket URL
  console.log(`[profiler] 正在连接 Inspector ...`);
  const wsUrl = await getWebSocketUrl(port);

  // 2. 建立 WebSocket 连接
  const ws = new WebSocket(wsUrl);
  await new Promise<void>((resolve, reject) => {
    ws.on('open', () => resolve());
    ws.on('error', (err) => reject(new Error(`WebSocket 连接失败: ${err.message}`)));
  });

  const cdp = new CDPClient(ws);

  try {
    // 3. 启用 Profiler
    await cdp.send('Profiler.enable');
    console.log(`[profiler] Profiler 已启用`);

    // 4. 设置采样间隔 (微秒，默认 1000 = 1ms)
    await cdp.send('Profiler.setSamplingInterval', { interval: 100 });

    // 5. 开始采样
    await cdp.send('Profiler.start');
    console.log(`[profiler] ⏱ 开始采样 (${duration}s) ...`);

    // 6. 等待指定时长
    await new Promise<void>((resolve) => setTimeout(resolve, duration * 1000));

    // 7. 停止采样
    console.log(`[profiler] 正在停止采样 ...`);
    const result = await cdp.send('Profiler.stop');

    // 8. 禁用 Profiler
    await cdp.send('Profiler.disable');

    // 9. 保存结果
    const profileData = JSON.stringify(result.profile);
    const outputDir = path.dirname(output);
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }
    fs.writeFileSync(output, profileData);

    const sizeMB = (Buffer.byteLength(profileData) / 1024 / 1024).toFixed(2);
    console.log(`[profiler] ✅ Profile 已保存: ${output} (${sizeMB} MB)`);
    console.log('');
    console.log(`[profiler] 查看火焰图:`);
    console.log(`  npx speedscope ${output}`);
    console.log(`  或 Chrome DevTools → Performance → Load profile`);
  } finally {
    cdp.close();
  }
}

// ============================================================
// 入口
// ============================================================

const options = parseArgs();

runProfiler(options)
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error(`[profiler] ❌ 错误: ${err.message}`);
    process.exit(1);
  });
