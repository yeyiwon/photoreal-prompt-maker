# 인수인계: 실사화 프롬프트 제작기 (photoreal-prompt-maker)

작성 2026-12-21. 받는 사람: 이 프로젝트를 이어서 개발할 개발자 또는 AI(ChatGPT 등).

**이 프로젝트는 FORM 렌더링 엔진이 아니다.** 이미지를 만들거나 렌더링하지 않는다. 건축·인테리어 모델링 화면(캡처 또는 SketchUp 모델)과 우리말 요구를 받아, 사용자가 자기 ChatGPT에 붙여 넣을 **영어 프롬프트 글**을 쓰는 로컬 웹앱이다. 3D 화면(`studio/`)은 구도를 고르는 three.js 미리보기일 뿐이다. FORM 쪽 코드, 문서, 결정은 이 저장소에 없고 섞지 않는다.

이 문서의 사실은 2026-12-21에 코드, Git, 기록 문서를 직접 확인해 적었다. 확인하지 못한 것은 **미검증**이라고 적었다.

---

## 0. 한눈에

| 항목 | 값 |
|---|---|
| 목적 | 동생(건축·인테리어 모델링)에게 주는 개인 도구. 상업 제품 아님 |
| 현재 판 | 2.3.0 (태그 `v2.3.0`, GitHub Release 있음) |
| 기준 커밋 | `main` = 이 문서를 넣은 커밋. 그 직전 `76e99d1` (README 개편) |
| 실행 | `./setup.sh` → `./start.sh` (Mac, 리눅스), `start.bat` (Windows) → http://localhost:4173/smart/ |
| 핵심 의존성 | Node.js 22(외부 npm 패키지 0개), Ollama `qwen3:8b`, Mac은 Apple Vision + Foundation Models, 그 밖은 Ollama `qwen3-vl:8b-instruct`, `.skp`는 Blender 5 Python 또는 브라우저 Pyodide |
| 시험 | `npm test`. GitHub에서 새로 받으면 135개 중 **87 통과, 0 실패, 48 건너뜀**(시험 자료가 없는 45개와 Blender가 없는 3개. 12절). 원래 작업 폴더는 2026-12-21에 133/133 통과, 시험을 고친 뒤에는 미검증 |
| 검증된 OS | macOS 27.3 (M5 Pro 48GB) 한 대. **Windows 미검증** |
| 하지 않은 것 | 2.x가 쓴 프롬프트로 실제 이미지를 만들어 실사화 품질을 본 적 없음(예전 STEP 02·04 프롬프트로 만든 16장 기록은 있음, 12절) |

다음 개발자가 먼저 할 일: 1절의 '로컬에만 있는 것'이 보관됐는지 확인 → 3절대로 실행 → 10절의 결정 대기 항목을 사용자와 정리.

---

## 1. 저장소와 로컬 경로

| 무엇 | 위치 |
|---|---|
| GitHub (비공개) | https://github.com/yeyiwon/photoreal-prompt-maker |
| 기본 브랜치 | `main` |
| Release | https://github.com/yeyiwon/photoreal-prompt-maker/releases/tag/v2.3.0 |
| 웹판 (Vercel, AI 없음) | https://photoreal-prompt-maker.vercel.app |
| 로컬 작업 폴더 | Claude 데스크톱 앱이 이 작업 세션용으로 만든 **임시 폴더**. 절대 경로는 일부러 적지 않았다(개인 홈 경로가 저장소에 들어가면 `scripts/release.py`가 ZIP 만들기를 멈추고, 개인 경로를 올리지 않는 규칙이 있다). 세션을 지우면 이 폴더도 지워진다 |

**받는 쪽 시작 방법**: `git clone https://github.com/yeyiwon/photoreal-prompt-maker.git` (비공개라 초대된 계정 필요).

### 로컬에만 있고 GitHub에 없는 것 (원래 작업 폴더 기준)

일부러 올리지 않은 것들이다. 사용자가 "개인 SketchUp 파일, 실사화 이미지, 테스트 데이터, API 키, 개인정보, AI 모델 가중치, 불필요한 백업은 업로드하지 않는다"고 정했다. 이관할 때 필요하면 **사용자가 직접** 다른 곳에 보관해야 한다.

| 경로 | 크기 | 내용 | 필요성 |
|---|---|---|---|
| 브랜치 `wip/model-facts` (`1db03e4`) | 커밋 1개 | 미완성 연구: 3D 모델 사실(물체 종류·재질·카메라)을 추론에 넣기, 같은 입력 재사용. 9개 파일 +109/−12. 새 파일 `studio/facts.js` | 이어서 연구하려면 필요. **GitHub에 올리지 않음** |
| `test/seen/*.json` | 40KB, 10개 | Apple 비전 모델이 실제 이미지를 보고 낸 관찰값. 시험 자료 | 이 자료를 쓰는 시험에 필요(없으면 건너뜀) |
| `v2/benchmark/images/`, `v2/benchmark/seen/`, `v2/benchmark/prompts/` | 5.5MB | 기준 원본 이미지 4장(S1 라운지, S2 조감, S3 천장)과 관찰값 | 시험·벤치마크에 필요 |
| `step02/results/` | 24MB | 예전에 실제로 만든 실사화 결과 이미지 10장(A~D3)과 `marks.json` | 시험·결과 비교 엔진 평가에 필요 |
| `step04/runs/` | 14MB | 부분 수정 실험 결과 이미지 | 평가 재현에 필요 |
| `step05/truth.json`, `smart/truth.json` 등 | 수십 KB | 사람이 만든 정답표 | 채점 스크립트에 필요 |
| `smart/bench/` 결과 폴더(`final1~4`, `v21~v21j` 등) | - | 모든 벤치마크 실행 기록(실패 포함) | 2.0·2.1 수치의 근거 |
| `samples/`, `검증용/` | 1.5MB, 4.1MB | 견본 이미지와 그 프롬프트, 서점·료칸·정원 원본과 프롬프트 | 사람 검수 자료 |
| `backup/` | 156MB | 2.0·2.1 Mac 앱 zip, 2.0 소스, 실험 전 상태 | 이전 배포본 보존 |
| `dist/` | 160MB | Mac 앱 2.2 패키지와 zip | 이전 배포본 |
| `release/` | 8.7MB | 2.3.0 ZIP 두 개 (Release에 같은 파일 있음) | 없어도 됨 |
| `.build/` | 816KB | Swift로 빌드된 `vision`, `smart-see` | 없어도 됨. `setup.sh`가 다시 만든다 |
| 사용자의 개인 `.skp` 모델 | - | 앱 폴더 밖. 동작 확인에만 썼다 | **절대 저장소·문서·스크린샷에 넣지 않는다** |

---

## 2. 현재 커밋, 미커밋 변경, 배포 판

### Git
- `main`: `76e99d1` README 개편 → 그 위에 이 문서 커밋. 원격과 같다.
- 태그: `v2.1.0` (`5575473`), `v2.2.0` (`9b0eece`), `v2.3.0` (`326e7d1`).
- 그 밖의 브랜치: `readme-redesign` (원격에도 있음, `main`에 합쳐짐), `final-2.3` (로컬, `8d136df`), `wip/model-facts` (로컬만, 위 표).
- stash 없음. 이 문서를 쓰기 전 미커밋 변경은 없었다.
- `v2.3.0` 이후 `main`의 변경은 문서뿐이다: `DEPLOY.md`, `README.md`, `docs/readme/`, `.gitignore`, 설치 가이드 7절, 이 문서, `.env.example`. 프로그램 코드는 2.3.0과 같다.

### 배포된 것
| 판 | 어디 | 만든 커밋 | 상태 |
|---|---|---|---|
| 2.3.0 macOS ZIP | Release, 4,555,408 B, 249개 파일 | `326e7d1` | Mac에서 새 폴더에 풀어 설치부터 실행까지 확인 |
| 2.3.0 Windows ZIP | Release, 4,545,942 B, 245개 파일 | `326e7d1` | **미검증** |
| 웹판 | Vercel 운영 | 2.3.0 시점 정적 파일 38개 | 실제 주소에서 확인 |
| Mac 앱 2.2 | 로컬 `dist/` (저장소·Release에 없음) | `9b0eece` | 보관만 |
| Mac 앱 2.1, 2.0 | 로컬 `backup/dist-2.1`, `backup/dist-2.0` | `5575473` 등 | 보관만 |

Vercel에는 사고로 생긴 빈 프로젝트 `web`이 하나 더 있다. 지울지 사용자가 정하지 않았다.

---

## 3. 프로젝트 구조와 실행

### 실행
```bash
./setup.sh          # Mac·리눅스: Node, Ollama, 모델, Apple 모델 확인. 빠진 것은 물어보고 y만 설치
./start.sh          # 서버를 켜고 브라우저로 http://localhost:4173/smart/ 를 연다
./cli.sh doctor     # 상태 점검. 그 밖: setup, start, stop, update, version
npm test            # 시험 (12절 참고)
npm run docs        # docs/rules.md 다시 만들기
```
Windows: `start.bat` 두 번 누르기 (안에서 `setup.ps1 -Start`), 명령은 `cli.bat <명령>`.
개발용: `node smart/server.js` 또는 `npm start`. 3D 화면만: `node studio/server.js` (4176).

### 폴더 (이 문서를 넣기 전 추적 파일 311개)
| 경로 | 역할 | 지금 쓰임 |
|---|---|---|
| `smart/` | **첫 화면이자 핵심**. 자동 추론 서버(`server.js`), 엔진(`think.js`), 비전 대체(`eye.js`), 한국어 고정 번역(`ko.js`), Apple 보기(`see.swift`), 화면(`app.js`, `index.html`, `smart.css`), 벤치마크 스크립트(`bench/*.js`) | 예 |
| `studio/` | 3D 화면: `.skp`/`.glb` 열기, 걷기, 구도, 캡처. three.js r187(`vendor/three`). `.skp` 변환(`skp.py`, 웹은 `skp-worker.js` + `skp-web.zip`), 캡처 넘기기(`handoff.js`) | 예 |
| `server.js` (루트) | 공통 HTTP 서버. 화면 파일, `/status`, `/analyze`, `/cloud`, `/open`, `/sketchup`. `smart/server.js`가 이 서버 앞에 라우트를 더한다 | 예 |
| `v2/prompt.js` | 고정 프롬프트 틀(STEP 02의 'C'). `smart/think.js`가 이 틀을 쓴다 | 예 |
| `step02/measure.js`, `step04/area.js`, `step04/detect.js`, `step05/judge.js` | 원본과 결과 이미지의 픽셀 비교(결과로 고치기 기능) | 예 |
| `engine.js`, `rules.js`, `library.js`, `app.js`, `index.html`, `viewer.js`, `cloud.js`, `sketchup.js`, `style.css` | 예전 화면(1.x)과 그 엔진. 직접 설정과 웹판이 일부를 쓴다 | 일부 |
| `simple/` | '쉬운 화면'. 서버 없이 파일 하나로 여는 판 | 일부 (`compose.js`, `region.js`, `check.js`는 웹판이 씀) |
| `skp/` | `.skp` 읽기: `read.py` + `vendor/openskp`(MIT, 1.10.0) + `vendor/defusedxml` | 예 |
| `vision/main.swift` | Apple 모델로 이미지를 보는 프로그램(`look`) | 예 (Mac) |
| `cli.js`, `cli.sh`, `cli.bat`, `setup.sh`, `start.sh`, `setup.ps1`, `start.bat` | 실행 명령과 OS별 설치·실행 | 예 |
| `scripts/release.py` | 2.3.0 배포 ZIP 만들기 | 예 |
| `scripts/pack.sh`, `mac/` | Mac 앱 패키지(2.2까지 쓰던 방식) | 보관 |
| `scripts/skp-web.sh` | `studio/skp-web.zip` 다시 만들기 | 예 |
| `scripts/rules-doc.js` | `docs/rules.md` 만들기 | 예 |
| `step02/`~`step05/`, `step03/` | 예전 실험 단계 코드와 보고서 | 기록 |
| `docs/` | 설치와 사용 가이드, 규칙 목록, 연구, 설명서 스크린샷(`guide/`), README 그림(`readme/`) | 예 |
| `test/` | 시험 9개 파일과 시험 자료 확인(`fixtures.js`) | 예 |
| 루트 `*.md` | `DEPLOY.md`(배포 기록), `PROJECT_AUDIT.md`, `DEVELOPMENT_ROADMAP.md`, `QUALITY_BENCHMARK.md`, `PROMPT_ENGINE_V2.md`, `ARCHVIZ_RESEARCH.md` (예전 기록) | 기록 |

README 그림을 다시 만들 때: `node docs/readme/demo-model.js 견본.glb`로 개인 자료 없는 데모 모델(견본 열람실, 상자 269개)을 만들고, 3D 화면에서 찍은 캡처를 `docs/readme/plates.html` 옆에 두고 브라우저로 연다(그 파일이 `capture.png`, `studio.png`, `request.png`, `result.png`를 찾는다).

---

## 4. 구현된 기능과 사용자 흐름

1. **모델 열기**: 첫 화면에서 이미지(PNG/JPG/WebP)를 올리거나 '3D 모델(.skp)을 열어 구도 고르기' → `/studio/`에서 `.skp`, `.glb`를 연다.
2. **구도 잡기**: 돌려 보기, 걷기(WASD, 바닥 두 번 눌러 서기), 시야각, 눈높이, 비율. '이 구도로 프롬프트 만들기' → 1920px 캡처가 IndexedDB를 거쳐 프롬프트 화면으로 넘어온다(꺼내면 바로 지움).
3. **바라는 점 적기**: 우리말 한 줄(예: "늦은 오후 햇빛이 창으로 길게. 책장과 책 배치는 그대로"). 비워 두면 원본 보존용 글만 쓴다.
4. **프롬프트 받기**: 5단계 진행 표시 → 영어 프롬프트(9개 부분) + 장면 요약 + '이렇게 판단했습니다'(요구 반영, 꼭 지킬 것, 사실감, 나오기 쉬운 실수). 상자 안에서 고치고 복사, '고친 글 되돌리기'. '한국어로 보기'.
5. **ChatGPT에서 실사화**: 사용자가 캡처와 프롬프트를 직접 붙여 넣는다. 프로그램은 보내지 않는다.
6. **결과 올려서 고치기**: ChatGPT 결과를 올리면 원본과 픽셀 비교로 달라진 곳 후보를 보이고, 고를 자리를 받아 부분 수정 글과 전체 재생성 글을 쓴다.
7. **직접 설정**(AI 없음): 빛(부드러운 낮, 흐린 날, 아침, 저녁), 창 방향, 밝기, 반사 버튼 → 시험에서 가장 안정적이던 문장에 더한다. 이미지 내용은 반영하지 않는다.

| 기능 | AI 있음 | AI 없음 (기본 모드) | 웹판 |
|---|---|---|---|
| `.skp`/`.glb` 열기, 3D 구도, 캡처, 이미지 올리기 | 됨 | 됨 | 됨 |
| 직접 설정, 편집, 복사 | 됨 | 됨 | 됨 |
| 자동 프롬프트, 한국어 보기, 결과로 고치기 | 됨 | 안 됨 | 안 됨 |

AI가 준비되지 않으면 화면이 이유를 한국어로 보이고 '직접 설정으로 하기' 단추를 준다. 웹판은 `/ready`가 404인 것으로 웹임을 알고 직접 설정만 보인다.

---

## 5. 프롬프트 생성 엔진 구조

진입점: `smart/server.js`의 `JOBS.think` → `smart/think.js`의 `make()`. 서버는 요청을 한 번에 한 건씩 줄 세워 처리하고(`queue`), 진행을 NDJSON으로 흘려보낸다(`stage`, `seen`, `done`, `error`). 브라우저 연결이 끊기면 `AbortController`로 Ollama 생성까지 멈춘다.

| 단계 (`smart/app.js` STEPS) | 하는 일 | 누가 | 코드 |
|---|---|---|---|
| look 이미지 보기 | 전체 한 번 + 여섯 칸(위·아래 × 왼·가운데·오른)을 원본과 좌우 반전으로 두 번씩. 칸에서 두 번 + 전체에서도 본 것만 '확인됨'. 색·표면은 두 번 같을 때만 | Mac: Apple Vision + Foundation Models(`vision/main.swift`=look, `smart/see.swift`=see). 그 밖: Ollama `qwen3-vl:8b-instruct` (`smart/eye.js`, 같은 질문·같은 JSON 모양) | `server.js` `run()`, `eye.js` |
| (근거 목록) | 관찰을 E1, E2… 근거로 정리, 뜻 없는 낱말 제거 | 규칙 | `think.js` `evidence()` |
| intent 요구 이해 | 목적, 범위(전체/빛만/재질만), 바꿀 것·지킬 것·모호한 말·부딪치는 요구, 결정(apply/keep/ask/drop) | `qwen3:8b`, 생각 끔 | `intent()`, `LISTENER` |
| plan 지킬 것 추론 | '확인됨' 관찰만 받아 장면 문장(구조, 물건, 표면, 위험)을 JSON으로 | `qwen3:8b`, **생각 켬(이 단계만)** | `reason()`, `THINKER`, `REASON` 스키마 |
| write 프롬프트 쓰기 | 고정 틀(`v2/prompt.js`의 C) 9개 부분 사이에 장면 문장을 끼움 | 코드 | `core()`, `draft()`, `merge()`, `render()` |
| check 규칙 검사 | 렌즈·과장·개수·관찰에 없는 물건·지어낸 배치/모양/부품·시각·재질·다른 이미지 번호·빈 선반·모순·필수 보존 조건(`MUST`). 걸린 장면 문장은 고치지 않고 **뺀다** | 규칙(AI 아님) | `judge()`, `lint()` |

- 9개 부분(`PARTS`): task, geometry, camera, objects, material, light, photo, avoid, verify. 화면에서는 `01 TASK DEFINITION` … 형식.
- `ask()`: Ollama `/api/chat`에 JSON 스키마(`format`)로 묻는다. 답이 깨지면 씨앗을 바꿔 한 번만 다시 묻는다. 모델이 실패하면 **규칙으로 몰래 대신하지 않고 오류를 보인다**.
- 생각이 끝나지 않으면 4,000토큰에서 끊고 생각 없이 다시 묻는다.
- 같은 이미지는 서버가 SHA-1로 최근 20장의 관찰을 기억한다(서버를 끄면 사라짐). 요구만 바꾸면 화면이 관찰을 다시 보낸다.
- 결과로 고치기: `JOBS.fix` → `think.js` `repair()`. 자리는 픽셀 비교(`step05/judge.js`)가 잰 값이고, 모델은 문제 **종류만** 고른다(`FIX` 스키마, 잰 종류와 맞지 않는 판단은 버림). 문장은 시험한 고정 문장(`MEND`).
- 한국어: `korean()`. 고정 문장은 사람 번역(`ko.js`), 장면 문장만 모델 번역. 자리 이름은 번역 전에 바꿔 넣고 번역 뒤 같은지 확인.
- `review`/`revise`(AI 검토, 고쳐 쓰기)는 2.1에서 흐름에서 뺐다. 벤치마크용으로만 남아 있다(11절).
- 규칙 목록 문서: `docs/rules.md` (`npm run docs`).

---

## 6. AI 모델, CLI, API, 로컬 AI 연결

| 무엇 | 쓰는 것 | 연결 |
|---|---|---|
| 글 모델 | Ollama `qwen3:8b` (5.2GB) | HTTP `OLLAMA_URL` (기본 `http://127.0.0.1:11434`), `/api/chat`, `/api/tags`(준비 확인) |
| 보는 모델 (Mac) | Apple Vision + Apple Foundation Models (macOS 27, Apple Intelligence 켜짐) | Swift 소스를 처음 실행 때 `swiftc`로 `.build/`에 빌드(`server.js` `prepare()`), 표준 입출력 JSON |
| 보는 모델 (그 밖) | Ollama `qwen3-vl:8b-instruct` (6.2GB) | 같은 Ollama HTTP. 이미지 자르기·뒤집기는 브라우저가 해서 보낸다(Node에 이미지 라이브러리가 없어서) |
| `.skp` 읽기 | Blender 5에 든 Python + openskp | `server.js` `findPython()`이 Blender Python을 찾음 |
| `.skp` (Blender 없음, 웹) | Pyodide v314.0.8 (jsDelivr CDN, 처음 약 10MB) | Web Worker |
| CLI | `cli.js` (외부 패키지 없음) | setup, start, stop(`.run/server.json`의 pid), doctor, update(`git pull --ff-only` 또는 Release 안내), version |
| 외부 유료 API | **쓰지 않는다** | - |
| OpenAI (예전 화면만) | 사용자가 자기 키를 화면에 넣을 때만, `cloud.js` → Responses API `store:false` | 키는 브라우저 변수에만, 저장 안 함 |
| SketchUp 브리지 (예전 화면만) | 2ez4gcx/sketchup-mcp의 `su_mcp` 확장, TCP `127.0.0.1:9876` | `ping`, `model_info`, `export_png`만 보냄. **실제 SketchUp에서 미검증** |

서버 보안: `localhost`/`127.0.0.1` 호스트와 같은 출처만 받는다(다른 사이트의 요청 403). 요청 본문 60MB 제한. 서버 소스·`package.json`·`.build`·시험 자료 경로는 404(시험으로 확인).

모델을 바꿀 때: 2.1의 품질 수치는 `qwen3:8b` + Apple 모델로 잰 값이다. 다른 모델이면 `smart/bench/final.js` 10개 조건과 사람 채점을 다시 해야 한다.

---

## 7. SketchUp 파일과 이미지 처리

- **`.skp` (로컬)**: 브라우저가 파일을 `/studio/open`으로 올림 → 임시 폴더에 두고 Blender Python으로 `studio/skp.py` 실행(`skp/read.py` + openskp, 계층·이름·태그·재질·카메라·텍스처 유지) → 공통 모델 자료로 돌려주고 임시 파일 삭제. 원본은 읽기만 한다. 최대 600MB.
- **`.skp` (Blender 없음, 웹판)**: 같은 `skp.py`를 Pyodide로 브라우저 안에서 돌린다. 파일은 밖으로 나가지 않는다. `skp.py`나 `skp/`를 고치면 `zsh scripts/skp-web.sh`로 `studio/skp-web.zip`을 다시 만들어야 하고, 안 하면 `studio/studio.test.js`가 실패한다.
- **`.glb`**: 브라우저에서 바로(three.js). 압축 glb(Draco/Meshopt/KTX2)와 `.gltf`는 지원하지 않는다.
- **지원 형식 확인 범위**: SketchUp 2027(80.6MB 매장 모델, 물체 39,304개), 2017(예제). 2018~2026 형식은 실제 파일로 확인하지 못했다.
- **캡처**: three.js로 1920×1080 PNG → IndexedDB → 프롬프트 화면이 꺼내고 바로 지움.
- **이미지 전송**: 서버는 이미지를 저장하지 않는다. 관찰 캐시는 메모리에만. 컴퓨터 밖으로 나가는 경우는 사용자가 ChatGPT에 직접 붙여 넣을 때, 예전 화면에서 자기 OpenAI 키로 분석할 때뿐이다. 웹에서 `.skp`를 처음 읽을 때 Pyodide를 받지만 모델 파일은 보내지 않는다.
- 3D 화면의 빛·재질·물체 편집 기능(예전 STEP 06 스튜디오)은 코드에 남아 있지만 화면에서 감췄다.

---

## 8. 원본 구조, 카메라, 텍스트 보호

보호는 **ChatGPT에 보내는 글의 문장**으로만 한다. 생성 모델이 지킨다는 보장은 없다.

- **고정 보존 문장**: `v2/prompt.js`의 C 틀. STEP 02에서 결과가 가장 안정적이던 판. 예: "Image 1 is a finished design, not a suggestion, and it decides everything this text leaves out."
- **필수 조건 검사** (`think.js` `MUST`): 바꿔도 되는 범위(`Change only`), 우선순위, 카메라 고정, 구조선 유지(`edges … line for line`), 물체의 수와 자리, 빈 곳 유지(`stay empty`), 바탕색 유지, 추가 금지(`Nothing is added`), 한 장으로 받기 등. 빠지면 규칙 검사가 잡는다.
- **카메라**: "Keep the camera of Image 1: position, height, direction, field of view, vanishing points and any tilt. Frame edges and the {비율} shape stay the same…". 사용자의 요구에 구도를 바꾸는 말이 있으면 넣지 않고 카메라 변경으로 따로 허락받게 한다(`v2/prompt.js`의 `LENS`, `REFRAME`). 잠근 구도에서는 "천장을 더 보이게" 같은 요청도 재구도 지시로 바꾸지 않는다(시험 있음).
- **텍스트·로고**: "Existing printed images and lettering stay in place. Lettering too small to read stays soft." 관찰에 글자·책·포스터·표지가 없으면 이 줄을 뺀다. 결과로 고치기에는 'text or logo damaged' 종류가 있다.
- **사용자가 지키라고 한 것**: `Protected by request: …` 문장으로 물건 부분에 넣는다. 같은 것은 두 번 쓰지 않는다.
- **범위 제한**: '빛만', '재질만' 요구는 틀의 첫 두 줄을 바꾸고 다른 부분을 잠근다.
- **지어내기 방지**: 관찰에 없는 물건, 배치, 모양, 부품, 시각, 재질을 쓴 장면 문장은 규칙이 뺀다. AI 장면 요약(`scene_ko`)은 화면 표시용이며 틀릴 수 있다(README 데모에서 눈높이 장면을 "위에서 내려다본"이라 씀. 그때 영어 본문에는 들어가지 않았음을 확인).

---

## 9. 설치 (Windows, macOS)

자세한 사용자용 설명: `docs/설치와 사용 가이드.md`.

| | macOS (Apple 칩) | Windows 10/11 |
|---|---|---|
| 받기 | Release의 `…-macos.zip` (`.bat`, `.ps1` 빠짐) | Release의 `…-windows.zip` (`.sh`, `.swift` 빠짐) |
| 준비 | `./setup.sh` | `start.bat` → `setup.ps1` |
| 꼭 필요 | Node.js 22 | Node.js 22 (없으면 winget으로 설치를 물음) |
| 선택 (AI) | Ollama + `qwen3:8b`. Apple 모델을 못 쓰면 `qwen3-vl:8b-instruct` | Ollama + `qwen3:8b` + `qwen3-vl:8b-instruct` (`VISION=ollama` 고정) |
| `.skp` | Blender 5 있으면 Blender Python, 없으면 브라우저 | 브라우저(Pyodide) |
| 메모리 | 16GB 이상 권장(Ollama 약 11GB 측정) | 같음(미검증) |
| 확인 | 새 폴더에 풀어 setup 약 5초, start, doctor, 3D→AI 프롬프트 70초 | **미검증**: `start.bat`, `setup.ps1` 문법, winget, SmartScreen, 콘솔 한국어, 속도, 메모리 |

Ollama나 모델이 없어도 `[선택]`으로 표시하고 기본 모드로 시작한다(실패로 끝내지 않음). `setup.ps1`은 UTF-8 BOM + CRLF, `start.bat`은 CRLF + ASCII만(`.gitattributes`가 지킴).

배포 ZIP 만들기: `python3 -I scripts/release.py` → `release/`. `git archive HEAD`의 커밋된 파일만 담고 시험·연구 문서·Mac 앱 빌드·Vercel 설정을 뺀다. `.skp/.glb/.env/.key/.pem`, backup·dist·검증용·samples·`.build`·`.run` 이름, `/Users/…` 경로, `sk-…`·`AKIA…` 키 모양, git 설정의 메일 주소가 보이면 멈춘다.

웹판 다시 올리기: Vercel이 커밋 작성자 메일을 계정과 잇지 못해 Git 폴더에서 바로 배포를 막는다(COMMIT_AUTHOR_REQUIRED). `.vercelignore`가 고른 38개 파일만 Git 정보 없는 임시 폴더에 복사하고 `.vercel/project.json`을 넣어 미리보기로 올린 뒤 `vercel promote`. **운영 배포는 사용자 승인 후에만.**

---

## 10. 해결하지 못한 버그와 기술적 한계

**결정이 필요한 것**
1. 시험 자료(1절 표)를 별도 비공개 저장소나 Release 첨부로 보관할지. `npm test`는 자료가 없는 시험을 이유와 함께 건너뛰게 바꿨다(2026-12-22). 그래서 새로 받은 사본과 GitHub Actions에서는 이미지 관찰값과 결과 비교를 쓰는 45개가 검증되지 않는다.
2. `wip/model-facts`를 GitHub에 올려 보존할지(배포에는 넣지 않음).
3. 빈 Vercel 프로젝트 `web`을 지울지.
4. API판(설치 없이 웹에서 AI)을 만들지. 만든다면 모델·키 방식. 바꿀 곳과 비용 추정은 `DEPLOY.md` 4절.

**알려진 품질 한계 (측정)**
- 보는 모델이 두 번 모두 잘못 본 것은 규칙으로 못 잡는다(서점 천장을 '왼쪽 위 벽', 료칸 '발코니'·'유리 전등' 등). 2.1 최종: 장면 문장 10개 중 틀림 3. 추론 모델(`qwen3:8b`)은 이미지를 직접 보지 않고 관찰만 읽는다.
- AI 장면 요약이 시점이나 공간 종류를 틀릴 수 있다(천장 없는 모델 → '외부 전경', 눈높이 → '위에서 내려다본').
- Ollama 비전 경로(Windows와 같은 경로)는 Apple 경로보다 덜 자세하고 느리다: 124~134초 대 61초, 책장 보존 문장이 빠진 예. 두 장만 비교.
- 자동 점검 통과 ≠ 품질. 2.0 final4는 자동 10/10이었지만 사람이 본 장면 문장 24%가 틀렸다.

**검증하지 않은 것**
- 2.x 프롬프트로 ChatGPT에서 실제 이미지를 만든 결과(실사화 품질 전체).
- 실제 Windows, 다른 Mac, 16GB Mac, Safari, Firefox, 실제 휴대폰, 스크린 리더.
- 실제 SketchUp Desktop 브리지 연결, 실제 OpenAI 키 분석, 내려받은 Mac 앱을 '그래도 열기'로 처음 여는 과정.
- 압축 glb, SketchUp 2018~2026 형식.

**제품 한계**
- 3D 화면은 실시간 렌더: 간접광 없음, 그림자 있는 조명 6개까지, 걷기는 벽 통과, 유리도 면으로 취급, SketchUp의 선·단면·스타일 안 옮김.
- 예전 화면(`index.html`)은 새로고침하면 작업이 사라진다. 첫 화면(smart)은 남는다.
- 오래된 문서 주의: `smart/README.md`의 "Windows에서는 AI 추론을 쓸 수 없습니다"는 2.3.0 이전 내용이다. 지금은 Ollama 비전으로 쓴다(단 미검증).
- Mac 앱(2.2, `scripts/pack.sh`)은 Apple 공증을 받지 않았다.

---

## 11. 시도했으나 실패한 방식과 원인

기록 문서에서 모은 것이다. 근거 파일을 함께 적었다. 수치는 문서에 적힌 값을 옮긴 것이며, 대부분의 근거 자료(이미지, 실행 기록)는 1절의 '로컬에만 있는 것'에 있다.

| 시도 | 결과 | 버린 이유 / 대신한 것 | 근거 |
|---|---|---|---|
| 프롬프트 A(한 문장), B(예전 9단계 엔진), C(같은 정보, 문장 재작성), D(C + 구조·가구 개수 체크리스트), 라운지 한 장면 10장 생성 | A 실패, 보존 점수 B 61/58, C 70/61, D 3/3 실패(빈 천장에 모두 조명이 생김, 원인 미확인) | C를 기본 틀로(지금 `v2/prompt.js`). B는 예비. C가 B보다 낫다는 차이는 미리 정한 기준보다 작아 **증명되지 않음** | `step02/REPORT.md` 결론 |
| 'Geometry Lock'(계획 1순위) | 만들지 않음 | D가 C를 이겨야 의미가 있었는데 D가 실패 | `DEVELOPMENT_ROADMAP.md` |
| D에서 떼어 낸 문장: 색 이름, 빈 천장 위치 설명 | 효과 근거 없음 | 쓰지 않음. 유리 밖 풍경 비우기 문장만 후보로 남았고 뒤에 단독 3/3 통과 | `step03/PROPOSAL.md`, `step04/runs/RESULT.md` |
| 부분 수정(마스크식) 글 | 3장 모두 적어 둔 기준은 통과했지만 F2가 천장 경계선을 지움, F1은 자리 밖 조명 3개를 지움 | 기준에 빈틈. 지금은 좁은 자리에서만 부분 수정을 권하고 넓거나 구도가 바뀌면 전체 재생성을 권함(`think.js` `repair()`) | `step04/runs/RESULT.md` |
| Apple 분석기로 전체 이미지를 한 번에 보기(큰 물건 5종) | 세 장면 모두 기둥, 천장 격자, 개수를 놓침 | 설계상 한계로 판단. 지금은 여섯 칸 × 원본·반전 두 번 보기 | `PROJECT_AUDIT.md` 자동 분석 시험 |
| 전체 이미지에 예/아니오 질문 | 기둥이 세 장면 모두 "없음" | 쓸 수 없음 | `step03/PROPOSAL.md` |
| 모델에게 원본·결과 두 장을 주고 "달라졌나" 묻기 | 일부러 바꾼 65건 중 60건을 "같다" | 버림. 픽셀 비교(`step05/judge.js`)로 자리를 찾음 | `step05/README.md` |
| 의심 자리를 모델이 한 번 더 보기 | 고른 자리에서는 15/15, 실제 흐름에서는 138개 중 33개를 '높음'으로 올렸는데 실제 기둥 손실 없음 | 버림 | `step05/rejected-second-look.txt` |
| 색 차이를 '높음'으로 판정 | 가장 강한 22개 중 5개만 맞음 | '중간'까지로 낮춤 | `step05/README.md` |
| AI 검토 + 고쳐 쓰기 (2.0) | 검토 53초(16번 호출), 고쳐 쓰기 31초. 전체 모델 단계 125~266초 | 2.1에서 뺌. 규칙 검사(1초 미만)로 대신. 29~56초가 됨. 틀린 장면 문장 수는 2.5→0.75개로 줄었지만 **비율**은 나아지지 않음(24%→27~50%) | `smart/README.md` 2.1 |
| 추론 단계에서 생각 끄기 (v21, v21b) | 20~33초로 빨랐지만 예시 문장을 베끼고 장면 문장 52%(11/21)가 틀림 | 추론 단계만 생각을 다시 켬 | `smart/README.md` |
| 수정 종류 판단에 생각 켜기 | 7/9로 같고 552초 대 7초 | 생각 끔 | `smart/bench/mend.txt` |
| 모델이 '확실하지 않은 것'과 빛 문장을 정하며 맴돎 | 4,000토큰까지 맴돎(맑은 한낮 요청 3장 중 2장) | 프롬프트에 들어가지 않는 칸이라 묻지 않게 함 → 0/13 | `smart/README.md` |
| 보는 모델에게 완성 문장을 그림과 대조시키기 | 틀린 문장 16/31을 찾았지만 맞는 문장 7/22도 틀렸다고 함 | 지우는 문장 셋 중 둘이 멀쩡해서 버림 | `smart/bench/vision-check.txt` |
| 프롬프트 변형 dev6, dev8, dev9 | 문장이 통째로 거절되거나 전보문처럼 끊김 | 되돌림 | `smart/README.md` |
| 확인 조건 강화 (v21d) | 확인된 관찰 정확도 134/141→87/89, 대신 꼭 알 것 54/66→45/66 | **버린 것이 아니라 채택한 절충**. 지금 설계 | `smart/README.md` |
| 비전 모델 `qwen3-vl:8b`(thinking 판) | `think:false`를 무시, 질문 하나에 40~73초, 1,500토큰에서 잘려 실패 | 기본을 `qwen3-vl:8b-instruct`로. 그래도 Apple보다 덜 자세함(두 장 비교) | `DEPLOY.md`, `smart/eye.js` 머리 주석 |
| `qwen3:8b`로 이미지 보기 | 글 전용 모델이라 볼 수 없음. macOS Vision 글자 읽기도 0건 | 쓰지 않음 | `step05/README.md` |
| SketchUp MCP 브리지 연결 | 가짜 브리지로만 시험 | 개발 Mac에 SketchUp을 두지 않기로 해 실제 연결 미검증. 브리지가 `run_ruby`도 받는 보안 위험 | `README.md` SketchUp 연결 |
| OpenAI 클라우드 분석 (`cloud.js`) | 가짜 서버로만 시험 | 실제 키 미검증. API판을 만들 때 재사용 후보 | `PROJECT_AUDIT.md`, `DEPLOY.md` 4절 |
| STEP 06 3D 렌더 스튜디오 | 목적이 프롬프트 생성기로 바뀌며 중단 | 2026-12-21 구도·캡처 입력으로만 되살림, 편집 기능은 감춤 | `studio/README.md` |
| 3D 모델 사실을 추론에 넣기, 같은 입력 재사용 | 관문 평가 전, studio→smart 연결 반쯤 | 사용자 지시로 중단. `wip/model-facts`에만 있음 | 커밋 `1db03e4` |
| Mac 앱 패키지 | 공증 없음, 처음 '그래도 열기' 필요 | 2.2에서 멈추고 2.3은 실행 스크립트 방식으로 | `DEPLOY.md` |
| Git 폴더에서 바로 Vercel 배포 | 커밋 작성자 메일을 Vercel 계정과 잇지 못해 막힘 | Git 정보 없는 임시 폴더로 복사해 배포. GitHub 자동 배포 연결 안 함 | `DEPLOY.md` |
| 2.3.0 fresh install에서 Apple 모델 판정 | `prepare()`가 진행 글을 표준 출력에 써서 "Apple 모델을 쓸 수 없다"로 오판 | `setup.sh`에서 `console.log=console.error`로 고침. 새 폴더 설치로 확인 | 커밋 `326e7d1` |
| README 데모 모델 첫판(천장 없음) | AI가 "외부 전경"으로 읽음 | 천장을 넣음. 그래도 시점을 "위에서 내려다본"으로 틀림 → 문서에 그대로 밝힘 | `docs/readme/demo-model.js` |
| 과거 Codex 결과로 본 가설 "새 조명 없음" 문장 | 그래도 천장 조명이 생기고 흰 선반이 갈색이 됨 | 문장만으로는 막지 못함을 기록 | `PROJECT_AUDIT.md` 과거 실사화 결과 |

### 지금 사실과 다른 옛 문서 (고치지 않았음)
- `PROJECT_AUDIT.md`: Git 저장소가 없다(지금은 있음), Windows 판이 없다(2.3.0 ZIP 있음, 미검증), 생성 이미지가 없다(STEP 02·04에서 16장 있음).
- `PROMPT_ENGINE_V2.md`: v2가 앱에 연결되지 않았다(지금 smart와 simple이 C 틀을 씀).
- `smart/README.md`: Apple Intelligence가 꼭 필요하고 Windows는 AI 추론 불가(2.3.0부터 Ollama 비전으로 가능, 미검증).
- `studio/README.md`: 배포본에 없다(Mac 2.2와 웹판에 있음).
- `DEPLOY.md` 제목 "2.1 기준"과 시험 122개(뒤 절은 2.3.0, 지금 135개).
- `simple/README.md`: 배포본이 simple을 먼저 연다(웹은 `/smart/`로 감).
- `step05/README.md`: qwen3:8b 안 씀, 분석은 배포에서 빼자(둘 다 뒤에 뒤집힘).
- `docs/research.md`의 이미지 모델 이름은 2026-12-19 기준, 다시 확인하지 않음.


---

## 12. 테스트 기록과 테스트 데이터

### 자동 시험 (`npm test`, Node 내장 `node:test`)
- 파일: `test/*.test.js`(cli, engine, line, pro, seen, server, sketchup, skp, standalone), `v2/v2.test.js`, `step02/step02.test.js`, `simple/simple.test.js`, `step04/step04.test.js`, `step05/step05.test.js`, `smart/smart.test.js`(모델 없이 도는 11개), `studio/studio.test.js`, `studio/smart-link.test.js`.
- 원래 작업 폴더(시험 자료 있음): **133 통과, 0 실패** (2026-12-21). 2026-12-22에 시험을 고친 뒤에는 이 폴더에서 다시 돌리지 않았다(**미검증**). `step04` 시험 2개를 분석 있음과 없음으로 나눠 전체가 135개가 됐으므로, 자료와 Blender가 있으면 135 통과, 0 건너뜀이어야 한다.
- GitHub에서 새로 받은 사본: **135개 중 87 통과, 0 실패, 48 건너뜀** (2026-12-22, Linux, Node 22). 건너뛴 이유는 시험 자료 없음 45개, Blender 5의 Python 없음 3개.
- 건너뛰는 방법: `test/fixtures.js`의 `missing(파일…)`이 필요한 자료가 있는지 보고, 없으면 `# SKIP 시험 자료 없음: 파일 이름`을 출력한다. 자료가 있으면 그대로 돈다. 자료가 있는데 값이 다르거나 읽지 못하면 실패한다. 자료를 쓰는 시험을 새로 만들 때도 이 함수를 쓴다.
- 고치기 전(2026-12-22 새 사본): 106개 중 74 통과, 29 실패, 3 건너뜀. 29개 모두 저장소에 없는 자료(`test/seen/*.json`, `v2/benchmark/seen/*.json`, `v2/benchmark/images/*.png`, `step05/truth.json`)를 열다가 났고, 코드 오류는 없었다. 그중 4개는 파일 전체가 열리지 않은 것(`simple`, `step04`, `step05`, `v2`)이라, 자료가 필요 없는 시험까지 돌지 않아 전체가 106개로 보였다.
- 자동 실행: `.github/workflows/test.yml`이 `main`에 push할 때와 PR에서 Node 22로 `npm test`를 돌린다.

### 실제 모델 실행 기록 (이미지 생성 없음)
| 무엇 | 자료 | 조건 | 결과 | 근거 |
|---|---|---|---|---|
| smart 2.1 최종(v21j) | 서점·료칸·정원(개발에 안 쓴 이미지), 요청 10개 | M5 Pro 48GB, qwen3:8b + Apple | 자동 기대 10/10, 498~591단어, 장면 문장 10개 중 틀림 3, 처음 이미지 65초(분석 38초), 요구만 바꿈 32초 | `smart/README.md` |
| 최종 점검 final-6/6b/6c | 서점 자연어 요청 6개 + 정원 흐린 날 | 같음 | 장면 문장 12개 중 틀림 1 | `smart/bench/final-6c` |
| 결과로 고치기 | STEP 02·04 실제 결과 4장 | 같음 | 자리 종류 7/9, 6초 | `smart/bench/mend.txt` |
| 이미지 이해 2.0 | 7장, 정답표 `smart/truth.json` | Apple | 확인됨 134/141(95%), 한 번만 본 것 81/105, 꼭 알 것 54/66 | `smart/bench/eyes.txt` |
| 요구 이해 | 요청 14개 | qwen3:8b | 54→58→64/66 점검 항목 | `smart/bench/intent-*.json` |
| 2.0 반복 벤치마크 final1~4 | 서점·료칸·정원 | 같음 | 사람이 본 틀린 장면 문장 51%→30%→25%→24%, 중앙 169~200초 | `smart/bench/final*`, `hand.json` |
| A·B·C 비교 | 10개 조건 | 같음 | A(직접 설정)는 버튼으로 못 담는 요구 4/10 | `smart/bench/compare.tsv` |
| 2.3.0 ZIP 새 설치 (Mac) | 견본 방 캡처, 사용자 `.skp`(80MB) | macOS 27.3 | setup 약 5초, 캡처→프롬프트 70초, `.skp` 14.5초, AI 없는 모드 정상, stop 정상 | `docs/설치와 사용 가이드.md` 7절 |
| Windows와 같은 경로 (Mac에서) | 견본 방, 도서관 캡처 | `VISION=ollama`, qwen3-vl:8b-instruct | 124.5초, 133.7초(Apple 경로 61.1초), `/fix` 73초 | `DEPLOY.md` |
| README 데모 (이번) | 견본 열람실 | Apple 경로 | 80.2초. 장면 요약 시점 틀림, 영어 본문은 문제 없음 | `docs/readme/result.png` |
| 3D 화면 | 80.6MB `.skp`(물체 39,304) | Chromium | 열기 14~17초(Blender), 웹 29초·약 1GB, 120fps | `studio/README.md`, `DEPLOY.md` |
| 웹판 실제 주소 | 견본 방 | Playwright Chromium | 첫 화면 안내, 3D 열기, 캡처 넘기기, 직접 설정, 390px 넘침 0 | `DEPLOY.md` |
| STEP 04 변경 탐지 | 합성 편집 65건(13종) + 실제 결과 10장 | 규칙 | 합성 65/65, 실제에서 빈 천장 조명 1/4, 새 화분 0/1 | `step04/README.md` |
| STEP 05 판정 | 3장면 × 32칸, 실제 라운지 결과 16장 | M5 Pro | '높음' 11/11 실제 변화, '중간' 18/60, 비교 0.61초 | `step05/README.md` |

### 실제 이미지 생성 기록 (이 도구의 2.x 프롬프트로는 0장)
- STEP 02: 라운지 원본 한 장 + 프롬프트 A~D, 10장. Codex CLI 0.172.0으로 생성(출처 표시는 `ChatGPT gpt-image`만). 채점자는 둘 다 Claude라 사람 평가를 대신하지 못함. 결과 `step02/results/`.
- STEP 04: 사용자의 Codex(ChatGPT 로그인)로 6장. 유리 문장 3/3 통과, 부분 수정 1/3 구조 실패. `step04/runs/`.
- **smart 2.x가 쓴 프롬프트, `검증용/`의 대표 프롬프트 3개, 3D 화면 캡처로는 이미지를 만든 적이 없다.** `QUALITY_BENCHMARK.md`의 ChatGPT 12장 계획도 실행하지 않았다. 실사화 품질은 미검증이다. `검증용/README.md`에 생성 후 확인할 목록이 있다.


### 시험 데이터 원칙
- 개인 모델(사용자의 `.skp`)은 동작 확인에만 쓰고 결과 캡처는 지웠다. 어떤 자료에도 넣지 않는다.
- 공개해도 되는 데모: `docs/readme/demo-model.js`(견본 열람실, 상자만), 설명서 스크린샷은 중립 견본 방으로 찍었다(`docs/guide/`).

---

## 13. 환경변수

`.env.example`에 모두 적었다. 프로그램은 `.env`를 읽지 않으며 셸 환경변수로 받는다. **비밀값은 하나도 없다.**

| 이름 | 기본값 | 쓰는 곳 |
|---|---|---|
| `PORT` | 4173 (`studio/server.js` 단독은 4176) | `server.js`, `cli.js`, `studio/server.js` |
| `OLLAMA_URL` | `http://127.0.0.1:11434` | `smart/think.js`, `smart/eye.js`, `cli.js`, `setup.sh`, `setup.ps1` |
| `THINK_MODEL` | `qwen3:8b` | `smart/think.js`, `cli.js`, setup |
| `VISION` | 비움 (`ollama`면 Ollama로 봄) | `smart/server.js`, `cli.js`, setup. Windows는 `setup.ps1`이 `ollama`로 고정 |
| `VISION_MODEL` | `qwen3-vl:8b-instruct` | `smart/eye.js`, `cli.js`, setup |
| `SKETCHUP_MCP_PORT` | 9876 | `server.js` (예전 화면) |
| `OPENAI_BASE_URL` | `https://api.openai.com/v1` | `server.js` (예전 화면, 시험용 가짜 서버) |

---

## 14. 배포본과 소스의 차이

| 비교 | 차이 |
|---|---|
| `main` vs `v2.3.0` | 문서만 다름(README, DEPLOY, 가이드, `docs/readme/`, 이 문서, `.env.example`, `.gitignore`). 프로그램 동작 같음 |
| Release macOS ZIP vs 소스 | `scripts/release.py`가 뺀 것: `test/`, `.github/`(2026-12-22 추가), `step03/`, `*.test.js`, `smart/bench/`, `v2/benchmark/`, `mac/`, `scripts/`, Vercel 파일, `DEPLOY.md`, 연구 문서, `*.command`, 그리고 `.bat`/`.ps1` |
| Release Windows ZIP vs 소스 | 위와 같고, 대신 `.sh`/`.swift`를 뺌 |
| 웹판 vs 소스 | `.vercelignore`가 고른 정적 파일 38개만(화면, 엔진 일부, three.js). 서버·AI·CLI 없음. `/ready` 404로 웹을 판단 |
| Mac 앱 2.2 (`dist/`) vs 소스 | `v2.2.0` 시점. 앱 번들 안에 Node와 분석기 포함. 그 뒤의 CLI, 기본 모드, Ollama 비전 경로는 없음 |
| Mac 앱 2.1 (`backup/dist-2.1`) | `v2.1.0` 시점. 3D 입력 없음 |
| `wip/model-facts` vs `main` | 미완성 연구. 배포본 어디에도 없음 |
