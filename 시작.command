#!/bin/zsh -il
cd "${0:a:h}" || exit 1
export PORT="${PORT:-42983}"
if ! command -v node >/dev/null || ! node -e 'process.exit(+process.versions.node.split(".")[0]>=22?0:1)'; then
  echo 'Node.js 22 이상이 필요합니다. https://nodejs.org/ 에서 LTS를 설치하거나 사진으로 시작.html을 사용하세요.'
  exit 1
fi
exec node smart/server.js --open
