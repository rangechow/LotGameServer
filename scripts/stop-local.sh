#!/bin/bash

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
PID_DIR="$PROJECT_ROOT/.pids"

stop_service() {
  local name="$1"
  local pidfile="$PID_DIR/$name.pid"

  if [ -f "$pidfile" ]; then
    local pid
    pid=$(cat "$pidfile")
    if kill -0 "$pid" 2>/dev/null; then
      kill "$pid"
      echo "[stop] $name stopped (PID: $pid)"
    else
      echo "[stop] $name not running (stale PID: $pid)"
    fi
    rm -f "$pidfile"
  else
    echo "[stop] $name: no PID file found"
  fi
}

stop_service "gateway"
stop_service "room-1"
stop_service "lobby-1"
stop_service "lobby-2"
stop_service "perfsvr"
stop_service "logsvr"

echo "[stop] Done"
