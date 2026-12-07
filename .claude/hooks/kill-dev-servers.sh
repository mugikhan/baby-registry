#!/usr/bin/env bash
# Stop hook: kill dev, preview, and test servers this project started.
set -u

project_dir="${CLAUDE_PROJECT_DIR:-$(cd "$(dirname "$0")/../.." && pwd)}"
pattern="${project_dir}/node_modules/.*(vite|workerd|wrangler|playwright|vitest)"

if pgrep -f "$pattern" >/dev/null 2>&1; then
  pkill -TERM -f "$pattern"
  sleep 1
  # Force-kill workerd children that ignore SIGTERM.
  pkill -KILL -f "$pattern" 2>/dev/null
fi

exit 0
