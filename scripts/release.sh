#!/usr/bin/env bash
set -euo pipefail

MSG="${1:-更新站点}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

git add -A

if git diff --cached --quiet; then
  echo "没有本地改动，直接同步服务器最新版本"
else
  git commit -m "$MSG"
fi

git push gitee master

ssh ubuntu@mhrealm.top '
  export PATH="$HOME/.local/bin:$PATH"
  cd /home/ubuntu/Astra-site
  git pull origin master
  pnpm install --frozen-lockfile
  pnpm build
'

echo "发布完成：https://mhrealm.top"
