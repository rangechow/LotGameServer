#!/bin/bash
set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
PID_DIR="$PROJECT_ROOT/.pids"

cd "$PROJECT_ROOT"

# Stop existing services if running
if [ -d "$PID_DIR" ] && ls "$PID_DIR"/*.pid >/dev/null 2>&1; then
  echo "[deploy] Stopping existing services..."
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
    echo "[deploy] ⚠ 端口 $port ($name) 被进程 $pid 占用，正在杀掉..."
    kill "$pid" 2>/dev/null || true
    sleep 1
    if kill -0 "$pid" 2>/dev/null; then
      kill -9 "$pid" 2>/dev/null || true
    fi
  fi
}

kill_port_holder 9200 "logsvr UDP"
kill_port_holder 9100 "gateway internal TCP"
kill_port_holder 9001 "gateway WS"
kill_port_holder 9300 "room internal TCP"

# Build
echo "[deploy] Building..."
"$SCRIPT_DIR/build.sh"

# Create PID directory
mkdir -p "$PID_DIR"

# Start LogSvr (first, so other services can send logs)
echo "[deploy] Starting LogSvr..."
node dist/services/logsvr/src/index.js > /dev/null 2>&1 &
LOGSVR_PID=$!
echo $LOGSVR_PID > "$PID_DIR/logsvr.pid"
echo "[deploy] LogSvr started (PID: $LOGSVR_PID)"

# Wait for LogSvr to be ready
sleep 1
if ! kill -0 $LOGSVR_PID 2>/dev/null; then
  echo "[deploy] ❌ LogSvr 启动失败（进程已退出），请检查端口 9200 是否被占用"
  exit 1
fi

# Start PerfSvr (before other services, so they can report perf data)
echo "[deploy] Starting PerfSvr..."
node dist/services/perfsvr/src/index.js > /dev/null 2>&1 &
PERFSVR_PID=$!
echo $PERFSVR_PID > "$PID_DIR/perfsvr.pid"
echo "[deploy] PerfSvr started (PID: $PERFSVR_PID)"
sleep 1

# Start Gateway (must be up before Room and Lobby connect to it)
echo "[deploy] Starting Gateway..."
node dist/services/gateway/src/index.js > /dev/null 2>&1 &
GATEWAY_PID=$!
echo $GATEWAY_PID > "$PID_DIR/gateway.pid"
echo "[deploy] Gateway started (PID: $GATEWAY_PID)"

# Wait for Gateway internal TCP server to be ready
sleep 2
if ! kill -0 $GATEWAY_PID 2>/dev/null; then
  echo "[deploy] ❌ Gateway 启动失败（进程已退出），请检查端口 9001/9100 是否被占用"
  exit 1
fi

# Start Room-1 (must be up before Lobby connects to it for internal requests)
echo "[deploy] Starting Room-1..."
node dist/services/room/src/index.js > /dev/null 2>&1 &
ROOM1_PID=$!
echo $ROOM1_PID > "$PID_DIR/room-1.pid"
echo "[deploy] Room-1 started (PID: $ROOM1_PID)"

# Wait for Room internal TCP server to be ready
sleep 1

# Start Lobby-1 (default config)
echo "[deploy] Starting Lobby-1..."
node dist/services/lobby/src/index.js > /dev/null 2>&1 &
LOBBY1_PID=$!
echo $LOBBY1_PID > "$PID_DIR/lobby-1.pid"
echo "[deploy] Lobby-1 started (PID: $LOBBY1_PID)"

# Start Lobby-2 (uses dev-lobby2.json config)
echo "[deploy] Starting Lobby-2..."
CONFIG_FILE=configs/dev-lobby2.json node dist/services/lobby/src/index.js > /dev/null 2>&1 &
LOBBY2_PID=$!
echo $LOBBY2_PID > "$PID_DIR/lobby-2.pid"
echo "[deploy] Lobby-2 started (PID: $LOBBY2_PID)"

sleep 1

echo ""
echo "[deploy] All services running:"
echo "  LogSvr  PID: $LOGSVR_PID"
echo "  PerfSvr PID: $PERFSVR_PID  (UDP: 9400, HTTP: 9401)"
echo "  Gateway PID: $GATEWAY_PID"
echo "  Room-1  PID: $ROOM1_PID   (nodeId=201, serviceId=room-1)"
echo "  Lobby-1 PID: $LOBBY1_PID  (nodeId=101, serviceId=lobby-1)"
echo "  Lobby-2 PID: $LOBBY2_PID  (nodeId=102, serviceId=lobby-2)"
echo ""
echo "  PerfSvr Dashboard: http://localhost:9401/"
echo ""
echo "Stop with: scripts/stop-local.sh"
