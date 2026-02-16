#!/bin/bash
set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

cd "$PROJECT_ROOT"

echo "[build] Cleaning dist/..."
rm -rf dist

echo "[build] Compiling TypeScript..."
npx tsc

echo "[build] Injecting log site information..."
npx ts-node --project tsconfig.json scripts/inject-logsite.ts

echo "[build] Copying proto files from game-shared..."
mkdir -p dist/packages/protocol/proto/apps/netdemo/client-server
if [ -f "../game-shared/packages/game-protocol/proto/apps/netdemo/client-server/messages.proto" ]; then
    cp "../game-shared/packages/game-protocol/proto/apps/netdemo/client-server/messages.proto" dist/packages/protocol/proto/apps/netdemo/client-server/
else
    echo "[build] Warning: Proto file not found in game-shared, skipping copy"
fi

echo "[build] Copying service-internal proto files..."
mkdir -p dist/packages/protocol/proto/service-internal
cp packages/protocol/proto/service-internal/messages.proto dist/packages/protocol/proto/service-internal/

echo "[build] Copying config files..."
mkdir -p dist/configs
cp configs/*.json dist/configs/

echo "[build] Done. Output in dist/"
