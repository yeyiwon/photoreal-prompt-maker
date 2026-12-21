# 배포 정리 (2.1 기준, 2026-12-21)

## 배포 결과

| | 주소 | 상태 |
|---|---|---|
| GitHub 저장소 (비공개) | https://github.com/yeyiwon/photoreal-prompt-maker | `main` 브랜치 |
| 웹 버전 (AI 없음) | https://photoreal-prompt-maker.vercel.app | Vercel Hobby(무료), 정적 파일 38개(three.js 11개 포함) |
| 로컬 AI 버전 2.2 | `dist/실사화 프롬프트 제작기.zip` (sha256 e802b5a4…,  39M) | 3D 입력 포함, 저장소에 넣지 않음 |
| 로컬 AI 버전 2.1 | `backup/dist-2.1/실사화 프롬프트 제작기.zip` (sha256 7f4ab65e…) | 그대로 보관 |

### 실제 주소에서 확인한 것 (Playwright Chromium, 2026-12-21)
- `/` → `/smart/`로 이동. 자동 추론 전환 단추는 감춰지고, 첫 화면은 “AI 분석 없이 동작”한다고 안내.
- 이미지 올리기: 정원 원본이 화면에 보임. 자연어 요청 칸은 나오지 않음.
- 직접 설정: ‘흐린 날’, 창 ‘왼쪽’을 고르니 overcast와 left가 든 9개 부분 프롬프트(3,107자).
- 편집: 프롬프트 상자 끝에 한 줄을 써 넣음.
- 복사: 단추가 ‘복사했습니다’로 바뀌고, 클립보드에 고친 줄까지 3,156자가 들어감.
- 이미지 전송 없음: 페이지가 보낸 GET 아닌 요청 0건.
- 콘솔 오류: `/ready` 404 한 건(AI 서버가 있는지 확인하는 요청이며, 이것으로 웹임을 판단함).
- 모바일 390px: 가로 넘침 없음.
- 서버 파일(`server.js`, `smart/think.js`, `cloud.js`, `package.json`, 벤치마크)은 모두 404.

### 배포 방법 (다시 올릴 때)
Vercel이 커밋 작성자 이메일을 Vercel 계정과 연결하지 못해 Git 폴더에서 바로 배포하는 것을 막습니다. 그래서 `.vercelignore`가 고른 파일만 Git 정보가 없는 임시 폴더에 복사해 `vercel deploy --prod`로 올렸습니다. GitHub 저장소와 자동 배포를 잇지 않았습니다. Git 이메일을 Vercel 계정에 추가하면 이 폴더에서 바로 배포할 수 있습니다.

## 1. 로컬 AI 버전 보존
- 2.1 zip(`backup/dist-2.1/`), 2.0 zip(`backup/dist-2.0/`), 2.0 소스(`backup/smart-2.0/`)는 그대로 있습니다. `dist/`와 `backup/`은 저장소에 없습니다.
- 이번에 바꾼 코드: `smart/app.js` 두 곳. Mac 앱(localhost)에서는 동작이 같고, 직접 설정의 프롬프트를 고칠 수 있게 된 것만 다릅니다. zip은 다시 만들지 않았습니다.

## 2. GitHub에 넣은 것과 뺀 것
- 넣음: 소스, 문서, 시험 코드, 벤치마크 스크립트, SketchUp 읽기용 외부 라이브러리(`skp/vendor`, 라이선스 포함). 279개 파일, 약 12.5MB.
- 뺌(`.gitignore`): 모든 이미지와 모델 파일(png, jpg, skp, glb 등), `samples/`, `검증용/`, 실행 기록(`smart/bench/` 결과 폴더와 채점 파일, `step02/runs`, `step02/results`, `step04/runs`, `test/seen`, 평가 json), `backup/`, `dist/`, `.build/`, `.impeccable/`, `.claude/`, `.env*`, `*.log`.
- 확인: 커밋된 파일에 png·jpg·벤치마크 기록·백업 0개, API 키 형태 문자열 없음. 개인 경로 검사에서 걸린 것은 외부 라이브러리 안의 정규식(`/Users/` 패턴) 하나뿐.
- 그래서 저장소만 받아서는 이미지와 기록이 필요한 시험(`npm test` 일부)이 돌지 않습니다. 전체 시험은 이 컴퓨터에서 122/122 통과.

## 3. 기능별: 웹에서 되는 것과 로컬 AI가 필요한 것

| 기능 | 무엇이 필요한가 | Vercel(API 없음) |
|---|---|---|
| 직접 설정(빛·창·밝기·반사를 골라 프롬프트 만들기) | 브라우저만 | **됨** (확인) |
| 프롬프트 복사, 직접 고치기 | 브라우저만 | **됨** |
| 쉬운 화면(`simple/`), 자세한 화면(`index.html`) | 브라우저만 | 올리지 않음(SketchUp·자동 분석 메뉴가 있어 웹에서 오해를 부름) |
| 이미지 분석(장면에서 확인된 것 찾기) | Apple Vision, Apple Foundation Models (macOS 27, Apple Intelligence) | **안 됨** |
| 자연어 요청 이해, 추론, 프롬프트 쓰기 | Ollama + qwen3:8b | **안 됨** |
| 한국어 풀이 | 서버(`smart/ko.js`)와 Ollama | 안 됨 |
| 결과 이미지로 고치는 글 | Ollama | 안 됨 |
| SketchUp 파일 열기, 3D로 구도 고르기 | 웹: 브라우저 + Pyodide / 로컬: 같은 서버의 `/studio/` + Blender Python | **됨** (실제 주소에서 확인). 로컬에서는 캡처가 자동 추론으로 이어짐 |

## 4. 설치 없이 웹에서 AI 분석·추론을 쓰려면

### 바꿔야 하는 곳 (아직 하지 않음)
- 보기: `smart/server.js`의 `look`/`see`(Apple 바이너리 13번 호출)를 이미지를 읽는 API 호출 1~2번으로 바꿉니다. 옛 화면의 `cloud.js`(사용자 OpenAI 키로 이미지 분석)가 같은 일을 하던 코드라 재사용할 수 있습니다.
- 추론: `smart/think.js`의 `ask()` 한 곳만 Ollama 대신 API로 보내면 됩니다. 나머지(프롬프트 틀, 규칙 검사, 한국어 고정 문장)는 그대로 씁니다.
- 서버: `smart/server.js`의 `/think`, `/fix`, `/korean`을 Vercel Function(`api/`)으로 옮깁니다.

### 품질
2.1의 수치(10/10, 틀린 장면 문장 10개 중 3개, 29~56초)는 **qwen3:8b와 Apple 모델로 잰 값**입니다. 다른 모델로 바꾸면 같은 품질이라고 말할 수 없습니다. 바꾸기 전에 `smart/bench/final.js`의 10개 조건과 사람 채점을 다시 해야 합니다. 이 시험도 이미지와 장면 글을 외부 API로 보내므로 승인이 필요합니다.

### 비용 추정 (확인 필요)
한 번 만들 때의 토큰은 로컬 실측(요청 이해 약 1,000/160, 추론 약 1,150/1,450 토큰)에 이미지 분석을 더해 **입력 약 5,000, 출력 약 3,000 토큰**으로 잡았습니다. 이미지 분석 토큰은 재지 않은 추정입니다.

| 모델 (2026-12 검색 기준 가격, 100만 토큰당 입력/출력) | 1회 | 월 200회 |
|---|---|---|
| OpenAI GPT-5 mini ($0.25 / $2.00) | 약 $0.007 (약 10원) | 약 $1.5 |
| Google Gemini 3.1 Flash-Lite ($0.25 / $1.50) | 약 $0.006 (약 8원) | 약 $1.2 |
| Anthropic Claude Haiku 4.5 ($1 / $5) | 약 $0.02 (약 28원) | 약 $4 |

원화는 1달러 1,400원으로 계산했습니다. 가격은 검색 결과라 업로드 직전에 각 회사 가격표에서 다시 확인해야 합니다. Gemini 무료 등급은 입력 데이터가 제품 개선에 쓰이므로 동생의 작업 이미지를 보내기에는 권하지 않습니다.

### Vercel
- 정적 화면만 올리면 Hobby(무료)로 충분합니다. Hobby는 개인·비상업용입니다.
- API를 붙이면 Function 요청 본문이 기본 4.5MB로 제한됩니다. 지금 화면은 이미지를 PNG base64로 보내므로 큰 캡처는 넘을 수 있습니다(JPEG로 보내도록 바꿔야 할 수 있음).
- 실행 시간은 `maxDuration`으로 정합니다. 플랜별 최대값은 이번에 확인하지 못했습니다.

### API 키를 어디에 둘까
| 방식 | 비용 내는 사람 | 위험 |
|---|---|---|
| Vercel 환경 변수에 내 키 | 사용자 | 주소를 아는 누구나 비용을 씀. 비밀번호 보호와 API 회사 쪽 월 한도가 꼭 필요 |
| 동생이 자기 키를 입력(`cloud.js` 방식, 저장하지 않음) | 동생 | 동생이 API 계정과 결제 수단을 만들어야 함 |
| 지금처럼 Mac 앱(로컬 AI) | 없음 | 웹이 아님 |

## 5. API 없는 웹 버전에서 되는 것과 안 되는 것
되는 것: 이미지 올리기, SketchUp(.skp)·.glb 모델을 열어 구도를 정하고 캡처해 프롬프트 화면으로 바로 넘기기, 빛(부드러운 낮·흐린 날·아침·저녁)·창 방향·밝기·반사 고르기, STEP 02에서 가장 안정적이던 C 구조 프롬프트, 직접 고치기, 복사.
안 되는 것: 이미지 내용 반영, 자연어 요청, 장면별 보호 문장, 한국어 풀이, 결과 이미지로 고치는 글. 웹 화면에는 이 기능의 입력 칸과 전환 단추를 보이지 않습니다.
이미지는 브라우저 안에서만 쓰입니다(정적 사이트라 받을 서버가 없음).

## 3D 모델 입력 (B 방식, 2026-12-21)
STEP 06 스튜디오(`studio/`)를 그대로 쓰고, 구도 고르기에 필요 없는 편집(물체 목록, 물체·빛·재질 탭, 렌더 목록)만 감췄습니다. 새 렌더링 엔진은 없습니다.

- **흐름**: 프롬프트 화면의 ‘3D 모델(.skp)을 열어 구도 고르기’ → 모델 열기 → 돌려 보기·걷기(WASD, 바닥 두 번 눌러 서기), 시야각·눈높이·비율 → ‘이 구도로 프롬프트 만들기’ → 1920px 캡처가 프롬프트 화면에 자동으로 열림.
- **웹에서 .skp 읽기**: 로컬 서버가 쓰던 `studio/skp.py`를 Pyodide v314.0.8(브라우저 안의 Python, Web Worker)로 그대로 돌립니다. 모델 파일은 브라우저 밖으로 나가지 않습니다. 처음 열 때 jsDelivr에서 Pyodide·numpy·shapely 약 10MB를 받고, 코드 묶음 `studio/skp-web.zip`(665KB)은 이 사이트에서 받습니다.
- **측정 (M5 Pro, Chromium, 80MB 모델)**: 브라우저 29초(Mac 네이티브 Python 13.5초), 메모리 약 1GB(끝나면 워커를 닫아 돌려줌). 물체 39,304개, 삼각형 2,669,359개.
- **네이티브와 결과 비교**: 계층·이름·태그·재질·카메라 동일, 텍스처 84개 바이트 동일. 1,330개 메시 중 7개에서 삼각형이 1~6개 더 나옴(전체 550,488 → 550,493). 면을 삼각형으로 나누는 라이브러리가 다르기 때문(Mac은 mapbox_earcut, 웹은 openskp의 순수 Python earcut)이고, 모양이 달라지는 차이는 아닙니다.
- **캡처 연결**: 캡처한 PNG를 이 브라우저의 IndexedDB에 잠시 넣고 프롬프트 화면이 꺼내자마자 지웁니다(확인: 남은 항목 0).
- **안 되는 경우**: SketchUp 파일이 아니거나 손상된 파일, SketchUp 2027보다 새 형식은 이유를 화면에 알립니다. 인터넷이 없으면 처음 읽기 도구를 받지 못합니다. 휴대폰처럼 메모리가 적은 기기에서는 큰 모델이 열리지 않을 수 있습니다(시험하지 않음). 그때는 SketchUp에서 원하는 장면을 이미지로 내보내 A 방식(이미지 올리기)을 씁니다.
- **실제 주소에서 확인 (2026-12-21, Playwright Chromium, 데스크톱)**: 3D 링크 → 80MB `.skp` 29.9초에 열림 → 걷기·앞으로 이동·시야각 55°·눈높이 1.5m → 캡처 1920×1080이 프롬프트 화면에 자동으로 열림 → 흐린 날·창 정면 반영(overcast) → 한 줄 고쳐 복사, 클립보드 3,152자에 고친 줄 포함 → 넘긴 사본 남은 것 0개. GET 아닌 요청 0건, 콘솔 오류는 `/ready` 404뿐. `studio/server.js`, `studio/skp.py`는 404.
- **로컬 AI판과 연결 (2026-12-21)**: `node smart/server.js`가 `/studio/`로 3D 화면을 엽니다. 확인: 80MB `.skp` 14.3초(Blender Python, CDN 받지 않음) → 걷기·시야각·눈높이 → 캡처가 ‘자동 추론’ 상태로 열림 → 요구 ‘흐린 오후 빛으로, 책장과 테이블 배치는 그대로’로 63.6초에 프롬프트 3,373자(책장, 나무 테이블, overcast 포함). 2.2 패키지(2026-12-21)에 넣었습니다. 패키지 안의 서버로 다시 확인: 80MB `.skp` 14.4초 → 걷기 → 1920×1080 캡처가 ‘자동 추론’ 상태로 열림, 남은 임시 자료 0, 콘솔 오류 0. Blender가 없는 Mac에서는 브라우저 안 읽기(Pyodide, 처음 약 10MB 내려받음)로 넘어갑니다.
- **코드를 고친 뒤**: `skp.py`나 `skp/`를 고치면 `zsh scripts/skp-web.sh`로 묶음을 다시 만듭니다. 묶음이 소스와 다르면 `studio/studio.test.js`가 실패합니다.

## 남은 결정
1. API판을 만들지, 만든다면 모델과 키 방식.
2. 실수로 생긴 빈 Vercel 프로젝트 `web`(파일은 `.gitignore` 하나, 모든 주소 404)을 지울지.

## 스크립트 배포: Windows, Mac, 리눅스 (2026-12-21)

네이티브 앱을 플랫폼마다 만들지 않고, 같은 로컬 웹앱을 실행 스크립트로 켠다. 받는 사람은 GitHub(비공개)에서 zip을 받아 푼다.

| 파일 | 하는 일 |
| --- | --- |
| `start.bat` | Windows에서 두 번 눌러 시작. ASCII만 써서 cmd가 깨지지 않게 하고, 한국어 안내는 `setup.ps1`이 한다 |
| `setup.ps1` | Node.js 22, Ollama, qwen3:8b, qwen3-vl:8b-instruct 확인. 빠진 것은 물어본 뒤 winget/ollama pull. `-Start`면 서버를 켜고 브라우저를 연다. UTF-8 BOM, CRLF(`.gitattributes`로 지킴) |
| `setup.sh`, `start.sh` | Mac, 리눅스의 같은 일. Mac은 Apple 모델을 먼저 쓰고, 못 쓰면 qwen3-vl:8b-instruct를 요구한다 |
| `smart/eye.js` | Apple 모델 대신 Ollama 비전 모델에 묻는다. Swift 두 파일과 같은 질문과 답 틀(JSON schema)을 쓰고, 같은 모양으로 낸다. 이미지 자르기와 뒤집기는 브라우저(`smart/app.js`의 `cut`)가 한다 |

- 서버 종료: 창을 닫거나 Ctrl+C. 서버가 SIGINT/SIGTERM/SIGHUP을 받아 닫고 안내한다. 이미 켜져 있으면 새로 켜지 않고 브라우저만 연다.
- Mac 앱(2.2, `scripts/pack.sh`)과 웹판(Vercel)은 그대로 둔다.
- 확인(Mac): `setup.sh --check` 정상/모델 없음/Ollama 꺼짐 세 경우, `start.sh` 실행·두 번째 실행·Ctrl+C 종료, Apple 경로로 견본 방 → 프롬프트 67.8초 3,363자.
- 확인(Mac에서 Windows 경로): `VISION=ollama` + 비전 모델만 가짜로 바꾼 프록시. 브라우저가 1920×1080 전체 2장과 640×540 칸 12장을 보내고, 비전 질문 19번 뒤 진짜 qwen3:8b가 28.2초에 3,274자 프롬프트(shelves, table, overcast 포함)를 씀. 콘솔 오류 0.
- 확인(Mac에서 실제 비전 모델): qwen3-vl:8b(thinking 판)는 `think:false`를 무시해 질문 하나에 40~73초, 1500토큰에서 잘려 실패. 그래서 기본을 `qwen3-vl:8b-instruct`로 바꿨다. instruct 판으로 견본 방 124.5초, 도서관 모델 캡처 133.7초(Apple 경로 61.1초), `/fix`(브라우저가 원본·결과 6칸씩 잘라 보냄) 73초. 콘솔 오류 0.
- 품질 비교(도서관 캡처 1장): Apple은 "외부 공간"과 책장별 책 보존 문장을 썼고, Ollama는 열린 공간을 "a room"이라 하고 책장 문장이 빠졌다. Apple보다 덜 자세하다. 두 장만 본 결과다.
- 미검증: 실제 Windows 실행 전부(`start.bat`, `setup.ps1` 문법, winget, SmartScreen, 콘솔 한국어 표시, 속도와 메모리).

## 2.3.0 배포 (2026-12-21)

| 무엇 | 주소 |
| --- | --- |
| GitHub (비공개, `main`) | https://github.com/yeyiwon/photoreal-prompt-maker |
| Release v2.3.0 | https://github.com/yeyiwon/photoreal-prompt-maker/releases/tag/v2.3.0 |
| macOS ZIP | https://github.com/yeyiwon/photoreal-prompt-maker/releases/download/v2.3.0/photoreal-prompt-maker-2.3.0-macos.zip |
| Windows ZIP | https://github.com/yeyiwon/photoreal-prompt-maker/releases/download/v2.3.0/photoreal-prompt-maker-2.3.0-windows.zip |
| 웹 (AI 없음) | https://photoreal-prompt-maker.vercel.app |

- 이전 판은 태그 `v2.1.0`(5575473), `v2.2.0`(9b0eece)로 남겼습니다. 2.1 소스는 지우거나 고치지 않았습니다.
- ZIP은 `python3 -I scripts/release.py`로 만듭니다. 커밋된 파일만 담고, 시험·연구 문서·Mac 앱 빌드·Vercel 설정을 뺍니다. 개인 경로, 키 모양 글, 만든 사람의 메일 주소가 있으면 멈춥니다. 올린 ZIP을 다시 받아 체크섬이 같은 것을 확인했습니다.
- 3D 모델 정보를 추론에 넣는 연구는 마치지 않아 배포에서 뺐습니다. 로컬 브랜치 `wip/model-facts`에만 있고 올리지 않았습니다.
- Vercel: 위 방법대로 `.vercelignore`가 고른 38개 파일만 Git 정보 없는 폴더에 담아 미리보기로 올린 뒤 운영으로 바꿨습니다. 실제 주소에서 첫 화면 안내, 3D 견본 방 열기, 캡처 넘기기, 직접 설정 프롬프트, 390px 폭 가로 넘침 없음(0px)을 확인했습니다. 서버·CLI·스크립트 파일은 404입니다. `/ready` 404는 웹판임을 알아내는 정상 동작입니다.
- Windows ZIP은 실제 Windows에서 실행해 보지 않았습니다. **미검증**입니다.
