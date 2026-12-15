#!/usr/bin/env bash
# Usage: scripts/deploy.sh dev|prod. Copies app/ to dev/ or to the repo root (keeping dev/).
set -euo pipefail
cd "$(dirname "$0")/.."
case "${1:-}" in
  dev) rm -rf dev && mkdir dev && cp -r app/. dev/ ;;
  prod) find . -maxdepth 1 -mindepth 1 ! -name dev ! -name app ! -name tests ! -name scripts ! -name node_modules ! -name .git ! -name .gitignore ! -name README.md ! -name package.json ! -name package-lock.json -exec rm -rf {} + ; cp -r app/. . ;;
  *) echo "dev or prod"; exit 1 ;;
esac
echo "deployed $1"
