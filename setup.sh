#!/usr/bin/env bash
# 실사화 프롬프트 제작기 준비 (macOS, 리눅스). 필요한 프로그램과 AI 모델이 있는지 보고, 없으면 방법을 알려 주거나 물어본 뒤 받는다.
# ./setup.sh          확인하고, 빠진 것이 있으면 설치할지 묻는다
# ./setup.sh --check  묻지 않고 확인만 한다. Node.js가 없으면 1로 끝난다. AI가 없으면 기본 모드라고 알리고 0으로 끝난다
set -u
cd "$(dirname "$0")"
CHECK=0; [ "${1:-}" = "--check" ] && CHECK=1
THINK="${THINK_MODEL:-qwen3:8b}"; EYE="${VISION_MODEL:-qwen3-vl:8b-instruct}"; OLLAMA="${OLLAMA_URL:-http://127.0.0.1:11434}"
FAIL=0; NOAI=0
ok() { printf '  [확인] %s\n' "$1"; }
bad() { printf '  [필요] %s\n' "$1"; FAIL=1; }
opt() { printf '  [선택] %s\n' "$1"; NOAI=1; } # AI가 없어도 기본 기능은 쓴다
ask() { [ "$CHECK" = 1 ] && return 1; printf '  %s [y/N] ' "$1"; read -r a; [ "$a" = y ] || [ "$a" = Y ]; }
up() { curl -s -m 3 "$OLLAMA/api/tags" >/dev/null 2>&1; }
has() { curl -s -m 3 "$OLLAMA/api/tags" | node -e 'let t="";process.stdin.on("data",d=>t+=d).on("end",()=>{const m=JSON.parse(t).models.map(x=>x.name);process.exit(m.includes(process.argv[1])||m.includes(process.argv[1]+":latest")?0:1)})' "$1"; }

echo '실사화 프롬프트 제작기 준비 상태를 확인합니다.'

# 1. Node.js 22 이상: 화면과 서버를 돌린다
if command -v node >/dev/null 2>&1 && [ "$(node -p 'process.versions.node.split(".")[0]')" -ge 22 ]; then ok "Node.js $(node -v)"
else bad 'Node.js 22 이상이 필요합니다. https://nodejs.org 에서 LTS 버전을 설치한 뒤 다시 실행해 주세요.'; echo; echo '준비가 끝나지 않았습니다.'; exit 1; fi

# 2. Ollama: 이 컴퓨터 안에서 AI 모델을 돌린다(무료, 가입 없음)
if ! up; then
  if [ "$(uname)" = Darwin ] && [ -d /Applications/Ollama.app ]; then open -ga Ollama; for _ in 1 2 3 4 5 6 7 8 9 10; do up && break; sleep 1; done; fi
fi
if up; then ok 'Ollama가 켜져 있습니다.'
elif command -v ollama >/dev/null 2>&1 || [ -d /Applications/Ollama.app ]; then opt 'Ollama가 설치되어 있지만 꺼져 있습니다. AI 자동 생성을 쓰려면 Ollama 앱을 켜고(리눅스는 ollama serve) 다시 실행해 주세요.'
else opt 'Ollama가 없습니다. AI 자동 생성을 쓰려면 https://ollama.com/download 에서 설치하고 한 번 연 뒤 다시 실행해 주세요.'; fi

# 3. 이미지를 볼 방법: Mac은 Apple 모델을 먼저 쓰고, 쓸 수 없으면 Ollama 비전 모델을 쓴다
NEED_VISION=1
if [ "$(uname)" = Darwin ] && [ "${VISION:-}" != ollama ]; then # VISION=ollama면 Mac에서도 Ollama로 본다
  [ -x .build/smart-see ] || echo '  Apple 이미지 분석기를 준비합니다. 처음 한 번 1분쯤 걸립니다.'
  WHY="$(node -e 'console.log=console.error;const s=require("./server.js");const p=require("path");process.stdout.write(s.prepare(p.resolve("smart/see.swift"),p.resolve(".build/smart-see"))||s.prepare())' 2>/dev/null)"
  if [ -z "$WHY" ]; then ok '이미지는 이 Mac의 Apple 모델로 봅니다.'; NEED_VISION=0; else echo "  Apple 모델을 쓸 수 없어 Ollama 비전 모델로 봅니다. ($WHY)"; fi
fi

# 4. AI 모델
models="$THINK"; [ "$NEED_VISION" = 1 ] && models="$THINK $EYE"
if up; then
  echo '  AI 자동 생성에 쓰는 모델입니다. 받지 않아도 기본 기능은 쓸 수 있습니다.'
  for m in $models; do
    size='약 5GB'; [ "$m" = "$EYE" ] && size='약 6GB'
    if has "$m"; then ok "AI 모델 $m"
    elif ask "AI 모델 $m 이 없습니다. 지금 받을까요? ($size, 한 번만)"; then ollama pull "$m" && ok "AI 모델 $m" || opt "$m 을 받지 못했습니다. 인터넷 연결을 확인하고 다시 실행해 주세요."
    else opt "AI 모델 $m 이 없습니다. 나중에 ./setup.sh를 다시 실행하거나 ollama pull $m 으로 받을 수 있습니다($size)."; fi
  done
fi

# 5. SketchUp 파일: Blender 5가 있으면 이 컴퓨터에서 바로, 없으면 브라우저 안에서 읽는다(처음 한 번 약 10MB를 내려받음)
if [ -n "$(node -e 'process.stdout.write(require("./server.js").findPython())' 2>/dev/null)" ]; then ok 'SketchUp 파일은 Blender로 읽습니다.'; else ok 'SketchUp 파일은 브라우저 안에서 읽습니다.'; fi

echo
if [ "$FAIL" = 1 ]; then echo '준비가 끝나지 않았습니다. 위의 [필요] 항목을 해결한 뒤 다시 실행해 주세요.'; exit 1; fi
[ "$NOAI" = 1 ] && echo 'AI 없이 기본 모드로 씁니다: 3D 구도 고르기, 캡처, 직접 설정 프롬프트, 복사. AI 자동 생성은 위 [선택] 항목을 마치면 쓸 수 있습니다.'
[ -n "${STARTING:-}" ] || echo '준비가 끝났습니다. ./start.sh 로 실행하세요.'
