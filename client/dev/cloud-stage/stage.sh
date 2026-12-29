#!/bin/bash
# This server never shares processes, databases or ports with the testing environments.
set -euo pipefail
export PATH="$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
cd "$(dirname "$0")/../../.."
name=loveca-stage
url=http://127.0.0.1:5175/
log="$PWD/output/cloud-stage.log"
running() { tmux -L "$name" has-session -t "=$name" 2>/dev/null; }
ready() { curl --noproxy '*' --max-time 1 -fsS "$url" 2>/dev/null | grep -q 'cloud-stage-local'; }
case "${1:-start}" in
  start)
    if ! running; then
      if ! test -f client/node_modules/vite/bin/vite.js; then
        echo '缺少前端依赖，请在 loveca_stage 中运行 pnpm install --offline --frozen-lockfile。' >&2
        exit 1
      fi
      mkdir -p output
      tmux -L "$name" new-session -d -s "$name" -c "$PWD" \
        "exec \"$(command -v node)\" client/node_modules/vite/bin/vite.js --config client/dev/cloud-stage/vite.config.mjs > output/cloud-stage.log 2>&1"
    fi
    for _ in {1..60}; do
      if ready && running; then
        echo "云上花舞台已启动  $url"
        echo "LIVE 排练  ${url}?scene=live"
        echo "试用卡组  ${url}?deck=1"
        exit 0
      fi
      sleep 0.2
      running || break
    done
    echo '舞台预览未能启动，请检查 5175 端口和日志。' >&2
    tail -n 20 "$log" >&2
    exit 1
    ;;
  stop)
    if running; then tmux -L "$name" kill-session -t "=$name"; fi
    echo '舞台预览已停止。'
    ;;
  *) echo 'Usage: bash stage.sh [start|stop]' >&2; exit 2 ;;
esac
