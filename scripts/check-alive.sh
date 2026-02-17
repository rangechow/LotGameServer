#!/bin/bash
# ============================================================
# check-alive.sh — 检查所有已部署服务的进程是否存活
#
# 读取 .pids/ 目录下的 PID 文件，逐个检测进程状态。
#
# 用法:
#   ./scripts/check-alive.sh          # 检查所有服务
#   ./scripts/check-alive.sh gateway   # 只检查指定服务
#
# 退出码:
#   0  所有检查的服务均存活
#   1  存在已退出的服务
#   2  没有找到任何 PID 文件
# ============================================================

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
PID_DIR="$PROJECT_ROOT/.pids"

ALL_SERVICES=("logsvr" "perfsvr" "gateway" "room-1" "lobby-1" "lobby-2")

# 如果指定了服务名，只检查该服务
if [ -n "$1" ]; then
  SERVICES=("$1")
else
  SERVICES=("${ALL_SERVICES[@]}")
fi

# 检查 .pids 目录是否存在
if [ ! -d "$PID_DIR" ] || ! ls "$PID_DIR"/*.pid >/dev/null 2>&1; then
  echo "[check] 没有找到 PID 文件，服务可能尚未启动"
  exit 2
fi

ALIVE=0
DEAD=0
MISSING=0

for SVC in "${SERVICES[@]}"; do
  PIDFILE="$PID_DIR/$SVC.pid"

  if [ ! -f "$PIDFILE" ]; then
    printf "  %-12s  %s\n" "$SVC" "-- 无 PID 文件"
    MISSING=$((MISSING + 1))
    continue
  fi

  PID=$(cat "$PIDFILE")

  if kill -0 "$PID" 2>/dev/null; then
    printf "  %-12s  PID %-8s  ALIVE\n" "$SVC" "$PID"
    ALIVE=$((ALIVE + 1))
  else
    printf "  %-12s  PID %-8s  DEAD\n" "$SVC" "$PID"
    DEAD=$((DEAD + 1))
  fi
done

echo ""
echo "[check] alive: $ALIVE, dead: $DEAD, missing: $MISSING"

if [ $DEAD -gt 0 ]; then
  exit 1
fi

if [ $ALIVE -eq 0 ]; then
  exit 2
fi

exit 0
