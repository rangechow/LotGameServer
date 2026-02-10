#!/bin/bash
set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

cd "$PROJECT_ROOT"

echo "[build] Cleaning dist/..."
rm -rf dist

echo "[build] Compiling TypeScript..."
npx tsc

echo "[build] Copying proto files..."
mkdir -p dist/packages/protocol/proto
cp packages/protocol/proto/*.proto dist/packages/protocol/proto/

echo "[build] Done. Output in dist/"
