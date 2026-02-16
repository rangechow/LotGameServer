#!/bin/bash
# ============================================================
# trigger-perf.sh — 触发运行时 CPU Profile 采样
#
# 通过 Chrome DevTools Protocol 连接各服务的 Inspector 端口，
# 执行 CPU Profiling 并将结果保存为 .cpuprofile 文件。
#
# 前置条件: 已通过 deploy-perf.sh 启动服务（带 --inspect 参数）
#
# 用法:
#   ./scripts/trigger-perf.sh                 # 采样所有服务，默认 10 秒
#   ./scripts/trigger-perf.sh lobby-1         # 仅采样 lobby-1
#   ./scripts/trigger-perf.sh lobby-1 30      # 采样 lobby-1，30 秒
#   ./scripts/trigger-perf.sh all 20          # 采样所有服务，20 秒
#   ./scripts/trigger-perf.sh gateway 15      # 采样 gateway，15 秒
#
# Inspector 端口分配 (由 deploy-perf.sh 设定):
#   logsvr: 9220  perfsvr: 9221  gateway: 9222
#   room-1: 9223  lobby-1: 9224  lobby-2: 9225
# ============================================================
set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
PID_DIR="$PROJECT_ROOT/.pids"
PERF_DIR="$PROJECT_ROOT/perf-data"

cd "$PROJECT_ROOT"
mkdir -p "$PERF_DIR"

# ---- 参数 ----
TARGET="${1:-all}"
DURATION="${2:-10}"

# ---- 服务 → Inspector 端口映射 (兼容 Bash 3.2) ----
ALL_SERVICES=("logsvr" "perfsvr" "gateway" "room-1" "lobby-1" "lobby-2")
ALL_PORTS=(     9220     9221      9222      9223     9224     9225)

# 根据服务名查找端口号
get_port() {
  local name="$1"
  local i
  for i in "${!ALL_SERVICES[@]}"; do
    if [ "${ALL_SERVICES[$i]}" = "$name" ]; then
      echo "${ALL_PORTS[$i]}"
      return 0
    fi
  done
  return 1
}

# ---- 确定采样目标 ----
if [ "$TARGET" = "all" ]; then
  SERVICES=("${ALL_SERVICES[@]}")
else
  if get_port "$TARGET" > /dev/null 2>&1; then
    SERVICES=("$TARGET")
  else
    echo "[trigger-perf] ❌ 未知服务: '$TARGET'"
    echo ""
    echo "可用服务: ${ALL_SERVICES[*]}"
    echo "用法: $0 [service-name|all] [duration-seconds]"
    exit 1
  fi
fi

echo ""
echo "========================================================"
echo "[trigger-perf] CPU Profile 采样"
echo "  目标:  ${SERVICES[*]}"
echo "  时长:  ${DURATION}s"
echo "  输出:  $PERF_DIR/"
echo "========================================================"
echo ""

# ---- 检查服务是否存活 ----
ALIVE_SERVICES=()
for SVC in "${SERVICES[@]}"; do
  PIDFILE="$PID_DIR/$SVC.pid"
  if [ ! -f "$PIDFILE" ]; then
    echo "[trigger-perf] ⚠ $SVC: PID 文件不存在，跳过"
    continue
  fi
  PID=$(cat "$PIDFILE")
  if ! kill -0 "$PID" 2>/dev/null; then
    echo "[trigger-perf] ⚠ $SVC: 进程 $PID 不存在，跳过"
    continue
  fi
  ALIVE_SERVICES+=("$SVC")
done

if [ ${#ALIVE_SERVICES[@]} -eq 0 ]; then
  echo "[trigger-perf] ❌ 没有可采样的服务，请先运行 ./scripts/deploy-perf.sh"
  exit 1
fi

# ---- 并行启动所有采样任务 ----
PIDS=()
for SVC in "${ALIVE_SERVICES[@]}"; do
  PORT=$(get_port "$SVC")
  TIMESTAMP=$(date +%Y%m%d_%H%M%S)
  OUTPUT="$PERF_DIR/${SVC}_${TIMESTAMP}.cpuprofile"

  echo "[trigger-perf] → 启动采样: $SVC (port: $PORT, ${DURATION}s)"

  npx ts-node "$SCRIPT_DIR/profiler.ts" \
    --port "$PORT" \
    --duration "$DURATION" \
    --name "$SVC" \
    --output "$OUTPUT" &

  PIDS+=($!)
done

echo ""
echo "[trigger-perf] 等待所有采样完成 (${DURATION}s + 处理时间) ..."
echo ""

# ---- 等待所有采样完成 ----
FAILED=0
for PID in "${PIDS[@]}"; do
  if ! wait "$PID"; then
    FAILED=$((FAILED + 1))
  fi
done

echo ""
echo "========================================================"
if [ $FAILED -eq 0 ]; then
  echo "[trigger-perf] ✅ 所有采样完成"
else
  echo "[trigger-perf] ⚠ 完成，但有 $FAILED 个采样失败"
fi
echo ""
echo "  输出文件:"
ls -la "$PERF_DIR"/*.cpuprofile 2>/dev/null | while read -r line; do
  echo "    $line"
done
echo ""
echo "  查看火焰图:"
echo "    npx speedscope perf-data/<file>.cpuprofile"
echo "    或 Chrome DevTools → Performance → Load profile"
echo "========================================================"
