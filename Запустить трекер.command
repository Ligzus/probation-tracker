#!/bin/zsh
set -eu
cd "${0:A:h}"
umask 077
export PATH="$PWD/.runtime/bin:/Applications/IntelliJ IDEA.app/Contents/jbr/Contents/Home/bin:/opt/homebrew/bin:$PATH"
export npm_config_cache="$PWD/.runtime/cache"
node scripts/links.mjs
open "$PWD/.private/Локальные ссылки.html"
if curl -fsS --max-time 2 http://localhost:5173/ 2>/dev/null | grep -q 'Испытательный срок'; then

  exit 0
fi
echo 'Открываю локальный трекер. Для остановки нажмите Ctrl+C.'
exec npm run local
