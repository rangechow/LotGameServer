#!/bin/bash
# ============================================================
# stop-perf.sh — 停止性能分析模式的服务
#
# 1. 优雅停止所有服务（发送 SIGTERM，让进程正常退出，
#    这样 --cpu-prof 会自动在 perf-data/ 生成 .cpuprofile）
# 2. 打印所有生成的性能文件汇总
#
# 用法:
#   ./scripts/stop-perf.sh
# ============================================================

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
PID_DIR="$PROJECT_ROOT/.pids"
PERF_DIR="$PROJECT_ROOT/perf-data"

cd "$PROJECT_ROOT"
mkdir -p "$PERF_DIR"

echo ""
echo "========================================================"
echo "[stop-perf] 正在停止所有服务..."
echo "========================================================"
echo ""

# ---- 优雅停止各服务（发送 SIGTERM） ----
stop_service() {
  local name="$1"
  local pidfile="$PID_DIR/$name.pid"

  if [ -f "$pidfile" ]; then
    local pid
    pid=$(cat "$pidfile")
    if kill -0 "$pid" 2>/dev/null; then
      kill "$pid"
      echo "[stop-perf] $name stopped (PID: $pid) — 等待 .cpuprofile 生成..."
    else
      echo "[stop-perf] $name not running (stale PID: $pid)"
    fi
    rm -f "$pidfile"
  else
    echo "[stop-perf] $name: no PID file"
  fi
}

# 停止顺序：先停业务服务，最后停基础设施
stop_service "lobby-2"
stop_service "lobby-1"
stop_service "room-1"
stop_service "gateway"
stop_service "perfsvr"
stop_service "logsvr"

# 等待进程完全退出（--cpu-prof 需要进程正常退出才能生成文件）
echo ""
echo "[stop-perf] 等待进程退出并生成 profile 数据..."
sleep 3

# ============================================================
# 汇总
# ============================================================
echo ""
echo "========================================================"
echo "[stop-perf] 性能数据汇总"
echo "========================================================"
echo ""
echo "  📁 数据目录: $PERF_DIR/"
echo ""

# 列出 .cpuprofile 文件
CPUPROFILES=$(ls -1 "$PERF_DIR"/*.cpuprofile 2>/dev/null)
if [ -n "$CPUPROFILES" ]; then
  echo "  📊 CPU Profile 文件 (.cpuprofile):"
  for f in $CPUPROFILES; do
    SIZE=$(du -h "$f" | cut -f1)
    echo "    $SIZE  $(basename "$f")"
  done
  echo ""
  echo "  查看火焰图:"
  echo "    npx speedscope perf-data/<file>.cpuprofile"
  echo "    或 Chrome DevTools → Performance → Load profile"
else
  echo "  ⚠ 未找到 .cpuprofile 文件"
fi

echo ""
echo "========================================================"
echo "[stop-perf] 完成"
echo "========================================================"
