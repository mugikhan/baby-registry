#!/usr/bin/env bash
set -euo pipefail

mkdir -p backups
out="backups/$(date +%Y-%m-%d-%H%M).sql"
pnpm exec wrangler d1 export baby-registry-db-prod --remote --output "$out"
echo "Backup saved to $out"
