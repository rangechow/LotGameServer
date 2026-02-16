#!/bin/bash
# ============================================================
# deploy-perf.sh — 以性能分析模式部署所有服务
#
# 和 deploy-local.sh 功能一致，区别在于：
#   1. 每个 node 进程附加 --cpu-prof 参数（退出时自动生成 .cpuprofile）
#   2. 每个 node 进程附加 --inspect=<port> 参数（可运行时连接 Inspector 采样）
#   3. 所有 perf 产出统一输出到 perf-data/ 目录
#
# 用法:
#   ./scripts/deploy-perf.sh            # 部署并开始采集
#   ./scripts/trigger-perf.sh           # 运行时触发一次 CPU profile 快照
#   ./scripts/stop-perf.sh              # 停止服务 + 处理 prof 数据
#
# Inspector 端口分配:
#   logsvr:  9220    perfsvr: 9221    gateway: 9222
#   room-1:  9223    lobby-1: 9224    lobby-2: 9225
#
# 查看火焰图:
#   npx speedscope perf-data/<service>.cpuprofile
#   或 Chrome DevTools → Performance → Load profile
# ============================================================
set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
PID_DIR="$PROJECT_ROOT/.pids"
PERF_DIR="$PROJECT_ROOT/perf-data"

cd "$PROJECT_ROOT"

# ---- 停止已有服务（同时停 perf 模式和普通模式的进程） ----
if [ -d "$PID_DIR" ] && ls "$PID_DIR"/*.pid >/dev/null 2>&1; then
  echo "[perf-deploy] Stopping existing services..."
  "$SCRIPT_DIR/stop-perf.sh" 2>/dev/null || true
  "$SCRIPT_DIR/stop-local.sh" 2>/dev/null || true
fi

# ---- 检查并释放端口：确保关键端口没有被残留进程占用 ----
kill_port_holder() {
  local port="$1"
  local name="$2"
  local pid
  pid=$(lsof -ti :"$port" 2>/dev/null | head -1)
  if [ -n "$pid" ]; then
    echo "[perf-deploy] ⚠ 端口 $port ($name) 被进程 $pid 占用，正在杀掉..."
    kill "$pid" 2>/dev/null || true
    sleep 1
    # 如果还没死，强制杀
    if kill -0 "$pid" 2>/dev/null; then
      kill -9 "$pid" 2>/dev/null || true
    fi
  fi
}

kill_port_holder 9200 "logsvr UDP"
kill_port_holder 9100 "gateway internal TCP"
kill_port_holder 9001 "gateway WS"
kill_port_holder 9300 "room internal TCP"

# ---- 构建 ----
echo "[perf-deploy] Building..."
"$SCRIPT_DIR/build.sh"

# ---- 准备目录 ----
mkdir -p "$PID_DIR"
mkdir -p "$PERF_DIR"

# 清理旧的 perf 数据
rm -f "$PERF_DIR"/*.cpuprofile
rm -f "$PERF_DIR"/*.log
rm -f "$PERF_DIR"/*.txt
echo "[perf-deploy] Cleaned perf-data/ directory"

# ============================================================
# Node.js 性能分析参数说明：
#   --cpu-prof           进程退出时自动生成 .cpuprofile
#   --cpu-prof-dir       .cpuprofile 输出目录
#   --cpu-prof-name      .cpuprofile 文件名
#   --inspect=host:port  开启 Inspector，支持运行时 CDP 连接进行 CPU Profiling
#
# 注意: 不使用 --prof，因为在 Node.js v25 上 --prof 与 --cpu-prof
# 同时使用会导致 Segmentation fault。--cpu-prof + --inspect 已足够
# 覆盖所有性能分析场景。
# ============================================================

# ---- 启动 LogSvr ----
echo "[perf-deploy] Starting LogSvr..."
node --cpu-prof --cpu-prof-dir="$PERF_DIR" --cpu-prof-name=logsvr.cpuprofile \
  --inspect=127.0.0.1:9220 \
  dist/services/logsvr/src/index.js > /dev/null 2>&1 &
LOGSVR_PID=$!
echo $LOGSVR_PID > "$PID_DIR/logsvr.pid"
echo "[perf-deploy] LogSvr started (PID: $LOGSVR_PID, inspect: 9220)"
sleep 1
if ! kill -0 $LOGSVR_PID 2>/dev/null; then
  echo "[perf-deploy] ❌ LogSvr 启动失败（进程已退出），请检查端口 9200 是否被占用"
  exit 1
fi

# ---- 启动 PerfSvr ----
echo "[perf-deploy] Starting PerfSvr..."
node --cpu-prof --cpu-prof-dir="$PERF_DIR" --cpu-prof-name=perfsvr.cpuprofile \
  --inspect=127.0.0.1:9221 \
  dist/services/perfsvr/src/index.js > /dev/null 2>&1 &
PERFSVR_PID=$!
echo $PERFSVR_PID > "$PID_DIR/perfsvr.pid"
echo "[perf-deploy] PerfSvr started (PID: $PERFSVR_PID, inspect: 9221)"
sleep 1
if ! kill -0 $PERFSVR_PID 2>/dev/null; then
  echo "[perf-deploy] ❌ PerfSvr 启动失败（进程已退出），请检查端口是否被占用"
  exit 1
fi

# ---- 启动 Gateway ----
echo "[perf-deploy] Starting Gateway..."
node --cpu-prof --cpu-prof-dir="$PERF_DIR" --cpu-prof-name=gateway.cpuprofile \
  --inspect=127.0.0.1:9222 \
  dist/services/gateway/src/index.js > /dev/null 2>&1 &
GATEWAY_PID=$!
echo $GATEWAY_PID > "$PID_DIR/gateway.pid"
echo "[perf-deploy] Gateway started (PID: $GATEWAY_PID, inspect: 9222)"
sleep 2
if ! kill -0 $GATEWAY_PID 2>/dev/null; then
  echo "[perf-deploy] ❌ Gateway 启动失败（进程已退出），请检查端口 9001/9100 是否被占用"
  exit 1
fi

# ---- 启动 Room-1 ----
echo "[perf-deploy] Starting Room-1..."
node --cpu-prof --cpu-prof-dir="$PERF_DIR" --cpu-prof-name=room-1.cpuprofile \
  --inspect=127.0.0.1:9223 \
  dist/services/room/src/index.js > /dev/null 2>&1 &
ROOM1_PID=$!
echo $ROOM1_PID > "$PID_DIR/room-1.pid"
echo "[perf-deploy] Room-1 started (PID: $ROOM1_PID, inspect: 9223)"
sleep 1
if ! kill -0 $ROOM1_PID 2>/dev/null; then
  echo "[perf-deploy] ❌ Room-1 启动失败（进程已退出）"
  exit 1
fi

# ---- 启动 Lobby-1 ----
echo "[perf-deploy] Starting Lobby-1..."
node --cpu-prof --cpu-prof-dir="$PERF_DIR" --cpu-prof-name=lobby-1.cpuprofile \
  --inspect=127.0.0.1:9224 \
  dist/services/lobby/src/index.js > /dev/null 2>&1 &
LOBBY1_PID=$!
echo $LOBBY1_PID > "$PID_DIR/lobby-1.pid"
echo "[perf-deploy] Lobby-1 started (PID: $LOBBY1_PID, inspect: 9224)"

# ---- 启动 Lobby-2 ----
echo "[perf-deploy] Starting Lobby-2..."
CONFIG_FILE=configs/dev-lobby2.json \
  node --cpu-prof --cpu-prof-dir="$PERF_DIR" --cpu-prof-name=lobby-2.cpuprofile \
  --inspect=127.0.0.1:9225 \
  dist/services/lobby/src/index.js > /dev/null 2>&1 &
LOBBY2_PID=$!
echo $LOBBY2_PID > "$PID_DIR/lobby-2.pid"
echo "[perf-deploy] Lobby-2 started (PID: $LOBBY2_PID, inspect: 9225)"
sleep 1

echo ""
echo "========================================================"
echo "[perf-deploy] 所有服务已启动（性能分析模式）"
echo "========================================================"
echo ""
echo "  服务          PID          Inspect端口"
echo "  ─────────────────────────────────────────"
echo "  LogSvr      $LOGSVR_PID        9220"
echo "  PerfSvr     $PERFSVR_PID        9221"
echo "  Gateway     $GATEWAY_PID        9222"
echo "  Room-1      $ROOM1_PID        9223"
echo "  Lobby-1     $LOBBY1_PID        9224"
echo "  Lobby-2     $LOBBY2_PID        9225"
echo ""
echo "  Perf 数据目录:   $PERF_DIR/"
echo "  PerfSvr 仪表盘:  http://localhost:9401/"
echo ""
echo "  使用方式:"
echo "    1. 压测:     npx ts-node scripts/bench-click.ts"
echo "    2. 采样:     ./scripts/trigger-perf.sh [service|all] [seconds]"
echo "    3. 停止:     ./scripts/stop-perf.sh"
echo "    4. 火焰图:   npx speedscope perf-data/<service>.cpuprofile"
echo ""
