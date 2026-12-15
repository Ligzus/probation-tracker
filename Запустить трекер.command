#!/bin/zsh
set -eu
cd "${0:A:h}"
umask 077
export PATH="$PWD/.runtime/bin:/Applications/IntelliJ IDEA.app/Contents/jbr/Contents/Home/bin:/opt/homebrew/bin:$PATH"
export npm_config_cache="$PWD/.runtime/cache"
if curl -fsS --max-time 2 http://localhost:5173/ 2>/dev/null | grep -q 'Испытательный срок'; then
  open http://localhost:5173/
  exit 0
fi
echo 'Открываю локальный трекер. Для остановки нажмите Ctrl+C один раз и дождитесь сохранения.'
export TRACKER_OPEN=1
exec npm run local
