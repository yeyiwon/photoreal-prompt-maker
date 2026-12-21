#!/usr/bin/env bash
# 실사화 프롬프트 제작기 실행 (macOS, 리눅스). 준비 상태를 확인하고 서버를 켠 뒤 브라우저를 연다.
# 끝내려면 이 창에서 Ctrl+C를 누르거나 창을 닫는다. 하던 작업은 브라우저에 남아 다음에 이어진다.
cd "$(dirname "$0")"
STARTING=1 ./setup.sh || exit 1
echo '브라우저가 열립니다. 끝내려면 이 창에서 Ctrl+C를 누르세요.'
exec node smart/server.js --open
