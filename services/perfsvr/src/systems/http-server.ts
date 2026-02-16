import * as http from 'http';
import type { PerfStore, ServicePerfData } from './perf-store';

// ============================================================
// 生成 HTML 仪表盘页面（含折线图）
// ============================================================

function renderHtml(store: PerfStore): string {
  const allData = store.getAll();

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>PerfSvr - 性能监控仪表盘</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background: #0f1117;
      color: #e1e4e8;
      padding: 20px;
      min-height: 100vh;
    }
    .header {
      text-align: center;
      margin-bottom: 30px;
      padding: 20px;
      background: linear-gradient(135deg, #1a1d29, #252830);
      border-radius: 12px;
      border: 1px solid #30363d;
    }
    .header h1 { font-size: 24px; color: #58a6ff; margin-bottom: 8px; }
    .header p { color: #8b949e; font-size: 14px; }
    .service-card {
      background: #161b22;
      border: 1px solid #30363d;
      border-radius: 10px;
      margin-bottom: 20px;
      overflow: hidden;
    }
    .service-header {
      padding: 16px 20px;
      background: #1c2028;
      border-bottom: 1px solid #30363d;
      display: flex;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
    }
    .service-header h2 { font-size: 18px; color: #f0f6fc; }
    .badge {
      background: #1f6feb;
      color: #fff;
      padding: 2px 10px;
      border-radius: 12px;
      font-size: 12px;
      font-weight: 500;
    }
    .update-time { color: #8b949e; font-size: 13px; margin-left: auto; }
    .totals { color: #8b949e; font-size: 13px; }
    table { width: 100%; border-collapse: collapse; }
    th, td {
      padding: 10px 14px;
      text-align: right;
      font-size: 13px;
      border-bottom: 1px solid #21262d;
    }
    th {
      background: #1c2028;
      color: #8b949e;
      font-weight: 600;
      text-transform: uppercase;
      font-size: 11px;
      letter-spacing: 0.5px;
    }
    td:first-child, th:first-child { text-align: left; }
    tr:hover td { background: #1c2028; }
    code {
      background: #282e38;
      padding: 2px 6px;
      border-radius: 4px;
      font-size: 12px;
      color: #79c0ff;
    }
    .error { color: #f85149; font-weight: 600; }
    .empty {
      text-align: center !important;
      color: #484f58;
      padding: 20px !important;
    }
    .no-services {
      text-align: center;
      padding: 60px;
      color: #484f58;
      font-size: 16px;
    }
    .footer {
      text-align: center;
      margin-top: 20px;
      color: #484f58;
      font-size: 12px;
    }
    .footer a { color: #58a6ff; text-decoration: none; }
    .footer a:hover { text-decoration: underline; }

    /* ---- 折线图区域 ---- */
    .charts-section {
      background: #161b22;
      border: 1px solid #30363d;
      border-radius: 10px;
      margin-bottom: 20px;
      padding: 20px;
    }
    .charts-section h3 {
      color: #f0f6fc;
      font-size: 16px;
      margin-bottom: 6px;
    }
    .chart-tabs {
      display: flex;
      gap: 8px;
      margin-bottom: 16px;
      flex-wrap: wrap;
    }
    .chart-tab {
      padding: 6px 14px;
      border-radius: 6px;
      border: 1px solid #30363d;
      background: #1c2028;
      color: #8b949e;
      cursor: pointer;
      font-size: 13px;
      transition: all 0.2s;
    }
    .chart-tab:hover { border-color: #58a6ff; color: #c9d1d9; }
    .chart-tab.active {
      background: #1f6feb;
      color: #fff;
      border-color: #1f6feb;
    }
    .chart-container {
      position: relative;
      background: #0d1117;
      border-radius: 8px;
      border: 1px solid #21262d;
      padding: 12px;
      margin-bottom: 12px;
    }
    .chart-title {
      color: #8b949e;
      font-size: 12px;
      margin-bottom: 8px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    canvas {
      width: 100%;
      height: 200px;
      display: block;
    }
    .legend {
      display: flex;
      gap: 16px;
      flex-wrap: wrap;
      margin-top: 8px;
      padding: 8px 0;
    }
    .legend-item {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 12px;
      color: #8b949e;
      cursor: pointer;
    }
    .legend-item:hover { color: #c9d1d9; }
    .legend-color {
      width: 12px;
      height: 3px;
      border-radius: 2px;
    }
    .status-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 20px;
      padding: 12px 16px;
      background: #161b22;
      border: 1px solid #30363d;
      border-radius: 8px;
    }
    .status-dot {
      display: inline-block;
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #3fb950;
      margin-right: 6px;
      animation: pulse 2s infinite;
    }
    @keyframes pulse {
      0%, 100% { opacity: 1; }
      50% { opacity: 0.4; }
    }
    .status-text { color: #8b949e; font-size: 13px; }
    .refresh-btn {
      padding: 6px 14px;
      border-radius: 6px;
      border: 1px solid #30363d;
      background: #21262d;
      color: #c9d1d9;
      cursor: pointer;
      font-size: 13px;
      transition: all 0.2s;
    }
    .refresh-btn:hover { background: #30363d; border-color: #58a6ff; }
  </style>
</head>
<body>
  <div class="header">
    <h1>🚀 PerfSvr 性能监控仪表盘</h1>
    <p>实时自动刷新 | Prometheus 兼容</p>
  </div>

  <div class="status-bar">
    <div>
      <span class="status-dot"></span>
      <span class="status-text">服务数量: <strong id="svc-count">0</strong> | 当前时间: <span id="cur-time"></span></span>
    </div>
    <button class="refresh-btn" onclick="fetchData()">⟳ 立即刷新</button>
  </div>

  <!-- 折线图区域 -->
  <div id="charts-root"></div>

  <!-- 数据表格区域 -->
  <div id="tables-root"></div>

  <div class="footer">
    <p>Prometheus metrics: <a href="/metrics">/metrics</a> | History API: <a href="/api/history">/api/history</a></p>
  </div>

<script>
// ============================================================
// 配色方案
// ============================================================
const COLORS = [
  '#58a6ff', '#3fb950', '#d29922', '#f85149', '#bc8cff',
  '#79c0ff', '#56d364', '#e3b341', '#ff7b72', '#d2a8ff',
  '#39d353', '#a5d6ff', '#ffa657', '#ff9bce', '#7ee787',
];

// ============================================================
// 全局状态
// ============================================================
let historyData = [];   // ServiceHistory[]
let currentData = [];   // ServicePerfData[]
let selectedService = null;

// ============================================================
// 数据获取
// ============================================================
async function fetchData() {
  try {
    const [histRes, curRes] = await Promise.all([
      fetch('/api/history'),
      fetch('/api/current'),
    ]);
    historyData = await histRes.json();
    currentData = await curRes.json();
  } catch (e) {
    console.error('获取数据失败:', e);
    return;
  }
  // 自动选中第一个服务
  if (!selectedService && historyData.length > 0) {
    selectedService = historyData[0].serviceId;
  }
  render();
}

// ============================================================
// 渲染主逻辑
// ============================================================
function render() {
  document.getElementById('svc-count').textContent = currentData.length;
  document.getElementById('cur-time').textContent = new Date().toLocaleString('zh-CN');

  renderCharts();
  renderTables();
}

// ============================================================
// 折线图渲染
// ============================================================
function renderCharts() {
  const root = document.getElementById('charts-root');
  if (historyData.length === 0) {
    root.innerHTML = '<div class="no-services">暂无历史数据，等待服务上报...</div>';
    return;
  }

  // 构建 Tab 按钮
  const tabs = historyData.map(svc => {
    const active = svc.serviceId === selectedService ? ' active' : '';
    return '<div class="chart-tab' + active + '" onclick="selectService(' + "'" + svc.serviceId + "'" + ')">'+escapeHtml(svc.serviceId)+' <small>('+escapeHtml(svc.serviceType)+')</small></div>';
  }).join('');

  const svc = historyData.find(s => s.serviceId === selectedService);
  if (!svc || svc.points.length === 0) {
    root.innerHTML = '<div class="charts-section"><div class="chart-tabs">'+tabs+'</div><div class="empty">该服务暂无历史数据</div></div>';
    return;
  }

  root.innerHTML =
    '<div class="charts-section">' +
      '<h3>📈 历史趋势</h3>' +
      '<div class="chart-tabs">'+tabs+'</div>' +
      '<div class="chart-container"><div class="chart-title">请求速率 / 错误速率 (每秒)</div><canvas id="chart-requests" height="200"></canvas><div class="legend" id="legend-requests"></div></div>' +
      '<div class="chart-container"><div class="chart-title">平均延迟 (ms)</div><canvas id="chart-avg-latency" height="200"></canvas><div class="legend" id="legend-avg"></div></div>' +
      '<div class="chart-container"><div class="chart-title">P95 / P99 延迟 (ms)</div><canvas id="chart-p95-latency" height="200"></canvas><div class="legend" id="legend-p95"></div></div>' +
    '</div>';

  drawRequestsChart(svc);
  drawAvgLatencyChart(svc);
  drawP95LatencyChart(svc);
}

function selectService(id) {
  selectedService = id;
  renderCharts();
}

// ---- 绘制请求速率/错误速率折线图（每秒） ----
function drawRequestsChart(svc) {
  const canvas = document.getElementById('chart-requests');
  if (!canvas) return;

  const points = svc.points;
  const timestamps = points.map(p => p.timestamp);

  // 收集所有 cmd
  const cmdSet = new Set();
  points.forEach(p => p.cmds.forEach(c => cmdSet.add(c.cmdHex)));
  const cmds = Array.from(cmdSet);

  const series = [];
  cmds.forEach((cmdHex, i) => {
    series.push({
      label: cmdHex + ' req/s',
      color: COLORS[i % COLORS.length],
      data: points.map(p => { const c = p.cmds.find(x => x.cmdHex === cmdHex); return c ? c.requestsPerSec : 0; }),
      dash: false,
    });
    series.push({
      label: cmdHex + ' err/s',
      color: COLORS[i % COLORS.length],
      data: points.map(p => { const c = p.cmds.find(x => x.cmdHex === cmdHex); return c ? c.errorsPerSec : 0; }),
      dash: true,
    });
  });

  drawLineChart(canvas, timestamps, series, document.getElementById('legend-requests'));
}

// ---- 绘制平均延迟折线图 ----
function drawAvgLatencyChart(svc) {
  const canvas = document.getElementById('chart-avg-latency');
  if (!canvas) return;

  const points = svc.points;
  const timestamps = points.map(p => p.timestamp);

  const cmdSet = new Set();
  points.forEach(p => p.cmds.forEach(c => cmdSet.add(c.cmdHex)));
  const cmds = Array.from(cmdSet);

  const series = cmds.map((cmdHex, i) => ({
    label: cmdHex,
    color: COLORS[i % COLORS.length],
    data: points.map(p => { const c = p.cmds.find(x => x.cmdHex === cmdHex); return c ? c.avgLatency : 0; }),
    dash: false,
  }));

  drawLineChart(canvas, timestamps, series, document.getElementById('legend-avg'));
}

// ---- 绘制 P95/P99 延迟折线图 ----
function drawP95LatencyChart(svc) {
  const canvas = document.getElementById('chart-p95-latency');
  if (!canvas) return;

  const points = svc.points;
  const timestamps = points.map(p => p.timestamp);

  const cmdSet = new Set();
  points.forEach(p => p.cmds.forEach(c => cmdSet.add(c.cmdHex)));
  const cmds = Array.from(cmdSet);

  const series = [];
  cmds.forEach((cmdHex, i) => {
    series.push({
      label: cmdHex + ' P95',
      color: COLORS[i % COLORS.length],
      data: points.map(p => { const c = p.cmds.find(x => x.cmdHex === cmdHex); return c ? c.p95Latency : 0; }),
      dash: false,
    });
    series.push({
      label: cmdHex + ' P99',
      color: COLORS[i % COLORS.length],
      data: points.map(p => { const c = p.cmds.find(x => x.cmdHex === cmdHex); return c ? c.p99Latency : 0; }),
      dash: true,
    });
  });

  drawLineChart(canvas, timestamps, series, document.getElementById('legend-p95'));
}

// ============================================================
// 通用折线图绘制（Canvas 2D）
// ============================================================
function drawLineChart(canvas, timestamps, series, legendEl) {
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  const W = rect.width;
  const H = 200;
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  canvas.style.width = W + 'px';
  canvas.style.height = H + 'px';

  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);

  const padLeft = 60, padRight = 20, padTop = 10, padBottom = 30;
  const chartW = W - padLeft - padRight;
  const chartH = H - padTop - padBottom;

  // 求全局 Y 范围
  let yMin = Infinity, yMax = -Infinity;
  for (const s of series) {
    for (const v of s.data) {
      if (v < yMin) yMin = v;
      if (v > yMax) yMax = v;
    }
  }
  if (yMin === Infinity) { yMin = 0; yMax = 1; }
  if (yMax === yMin) { yMax = yMin + 1; }
  // 上下留 10% 余量
  const yRange = yMax - yMin;
  yMin = Math.max(0, yMin - yRange * 0.1);
  yMax = yMax + yRange * 0.1;

  const n = timestamps.length;

  // ---- 网格线 + Y 轴标签 ----
  ctx.strokeStyle = '#21262d';
  ctx.lineWidth = 1;
  ctx.fillStyle = '#484f58';
  ctx.font = '11px -apple-system, sans-serif';
  ctx.textAlign = 'right';
  const ySteps = 5;
  for (let i = 0; i <= ySteps; i++) {
    const y = padTop + chartH - (i / ySteps) * chartH;
    const val = yMin + (i / ySteps) * (yMax - yMin);
    ctx.beginPath();
    ctx.moveTo(padLeft, y);
    ctx.lineTo(padLeft + chartW, y);
    ctx.stroke();
    ctx.fillText(formatNum(val), padLeft - 6, y + 4);
  }

  // ---- X 轴标签（时间） ----
  ctx.textAlign = 'center';
  const xLabelCount = Math.min(n, 6);
  for (let i = 0; i < xLabelCount; i++) {
    const idx = Math.floor(i * (n - 1) / Math.max(1, xLabelCount - 1));
    const x = padLeft + (idx / Math.max(1, n - 1)) * chartW;
    const t = new Date(timestamps[idx]);
    const label = padZero(t.getHours()) + ':' + padZero(t.getMinutes()) + ':' + padZero(t.getSeconds());
    ctx.fillText(label, x, H - 6);
  }

  // ---- 画折线 ----
  for (const s of series) {
    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.dash ? 1.5 : 2;
    if (s.dash) { ctx.setLineDash([4, 3]); } else { ctx.setLineDash([]); }
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const x = padLeft + (n === 1 ? chartW / 2 : (i / (n - 1)) * chartW);
      const y = padTop + chartH - ((s.data[i] - yMin) / (yMax - yMin)) * chartH;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // ---- 图例 ----
  if (legendEl) {
    legendEl.innerHTML = series.map(s => {
      const style = s.dash ? 'border-top: 2px dashed '+s.color : 'background:'+s.color;
      return '<div class="legend-item"><span class="legend-color" style="'+style+'"></span>'+escapeHtml(s.label)+'</div>';
    }).join('');
  }
}

function formatNum(v) {
  if (v >= 1000000) return (v/1000000).toFixed(1)+'M';
  if (v >= 1000) return (v/1000).toFixed(1)+'K';
  if (v < 1 && v > 0) return v.toFixed(3);
  return Math.round(v).toString();
}

function padZero(n) { return n < 10 ? '0'+n : ''+n; }

function escapeHtml(str) {
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// ============================================================
// 数据表格渲染
// ============================================================
function renderTables() {
  const root = document.getElementById('tables-root');
  if (currentData.length === 0) {
    root.innerHTML = '<div class="no-services">暂无服务上报数据，等待服务连接...</div>';
    return;
  }

  root.innerHTML = currentData.map(svc => {
    const cmdRows = svc.stats.cmds.map(cmd => {
      const l = cmd.latency;
      return '<tr>' +
        '<td><code>'+escapeHtml(cmd.cmdHex)+'</code></td>' +
        '<td>'+cmd.requestCount+'</td>' +
        '<td class="'+(cmd.errorCount>0?'error':'')+'">'+cmd.errorCount+'</td>' +
        '<td>'+l.min.toFixed(3)+'</td>' +
        '<td>'+l.max.toFixed(3)+'</td>' +
        '<td>'+l.avg.toFixed(3)+'</td>' +
        '<td>'+l.p50.toFixed(3)+'</td>' +
        '<td>'+l.p95.toFixed(3)+'</td>' +
        '<td>'+l.p99.toFixed(3)+'</td>' +
        '<td>'+l.samples+'</td>' +
        '</tr>';
    }).join('');

    const lastUpdate = new Date(svc.lastUpdateTime).toLocaleString('zh-CN');

    return '<div class="service-card">' +
      '<div class="service-header">' +
        '<h2>'+escapeHtml(svc.serviceId)+'</h2>' +
        '<span class="badge">'+escapeHtml(svc.serviceType)+'</span>' +
        '<span class="update-time">最后更新: '+lastUpdate+'</span>' +
        '<span class="totals">总请求: '+svc.stats.totalRequests+' | 总错误: <span class="'+(svc.stats.totalErrors>0?'error':'')+'">'+svc.stats.totalErrors+'</span></span>' +
      '</div>' +
      '<table>' +
        '<thead><tr>' +
          '<th>CMD</th><th>请求数</th><th>错误数</th><th>Min(ms)</th><th>Max(ms)</th><th>Avg(ms)</th><th>P50(ms)</th><th>P95(ms)</th><th>P99(ms)</th><th>样本数</th>' +
        '</tr></thead>' +
        '<tbody>' + (cmdRows || '<tr><td colspan="10" class="empty">暂无数据</td></tr>') + '</tbody>' +
      '</table>' +
    '</div>';
  }).join('');
}

// ============================================================
// 初始化 + 定时刷新
// ============================================================
fetchData();
setInterval(fetchData, 5000);  // 每 5s 刷新一次
</script>
</body>
</html>`;
}

function escapeHtml(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// ============================================================
// PerfHttpServer —— HTTP 服务器，提供仪表盘和 Prometheus metrics
// ============================================================

export class PerfHttpServer {
  private readonly httpPort: number;
  private readonly store: PerfStore;
  private server: http.Server | null = null;

  constructor(httpPort: number, store: PerfStore) {
    this.httpPort = httpPort;
    this.store = store;
  }

  /**
   * 启动 HTTP 服务器
   */
  start(): Promise<void> {
    return new Promise<void>((resolve) => {
      const server = http.createServer((req, res) => {
        const url = req.url ?? '/';

        if (url === '/metrics') {
          // Prometheus 格式
          res.writeHead(200, {
            'Content-Type': 'text/plain; version=0.0.4; charset=utf-8',
          });
          res.end(this.store.toPrometheus());

        } else if (url === '/api/history') {
          // 历史数据 JSON API（供折线图使用）
          res.writeHead(200, {
            'Content-Type': 'application/json; charset=utf-8',
            'Access-Control-Allow-Origin': '*',
          });
          res.end(this.store.toHistoryJson());

        } else if (url === '/api/current') {
          // 当前快照 JSON API（供表格使用）
          res.writeHead(200, {
            'Content-Type': 'application/json; charset=utf-8',
            'Access-Control-Allow-Origin': '*',
          });
          res.end(JSON.stringify(this.store.getAll()));

        } else if (url === '/' || url === '/index.html') {
          // HTML 仪表盘
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(renderHtml(this.store));

        } else {
          res.writeHead(404, { 'Content-Type': 'text/plain' });
          res.end('Not Found');
        }
      });

      this.server = server;

      // unref() 避免阻止进程退出
      server.unref();

      server.listen(this.httpPort, () => {
        console.log(`[perfsvr] HTTP server listening on port ${this.httpPort}`);
        console.log(`[perfsvr] Dashboard: http://localhost:${this.httpPort}/`);
        console.log(`[perfsvr] Metrics:   http://localhost:${this.httpPort}/metrics`);
        resolve();
      });
    });
  }

  /**
   * 关闭 HTTP 服务器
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
