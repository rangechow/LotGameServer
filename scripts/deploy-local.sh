#!/bin/bash
set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
PID_DIR="$PROJECT_ROOT/.pids"

cd "$PROJECT_ROOT"

# Stop existing services if running
if [ -f "$PID_DIR/lobby.pid" ] || [ -f "$PID_DIR/gateway.pid" ] || [ -f "$PID_DIR/logsvr.pid" ]; then
  echo "[deploy] Stopping existing services..."
  "$SCRIPT_DIR/stop-local.sh" 2>/dev/null || true
fi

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

# Start Lobby
echo "[deploy] Starting Lobby..."
node dist/services/lobby/src/index.js > /dev/null 2>&1 &
LOBBY_PID=$!
echo $LOBBY_PID > "$PID_DIR/lobby.pid"
echo "[deploy] Lobby started (PID: $LOBBY_PID)"

# Wait for Lobby to be ready
sleep 2

# Start Gateway
echo "[deploy] Starting Gateway..."
node dist/services/gateway/src/index.js > /dev/null 2>&1 &
GATEWAY_PID=$!
echo $GATEWAY_PID > "$PID_DIR/gateway.pid"
echo "[deploy] Gateway started (PID: $GATEWAY_PID)"

sleep 1

echo ""
echo "[deploy] All services running:"
echo "  LogSvr  PID: $LOGSVR_PID"
echo "  Lobby   PID: $LOBBY_PID"
echo "  Gateway PID: $GATEWAY_PID"
echo ""
echo "Stop with: scripts/stop-local.sh"
