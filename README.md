# 실사화 프롬프트 제작기

모델링 화면과 우리말 요구를 읽고, ChatGPT에 붙여 넣을 프롬프트를 씁니다. 이미지를 만들거나 고치지는 않습니다.
API 키, 로그인, Claude가 필요 없습니다. 실사화는 사용자가 자기 ChatGPT에서 합니다.

첫 화면은 [smart/](smart/README.md)입니다. 이 컴퓨터 안의 AI 두 개(보는 모델: Mac은 Apple 모델, 그 밖은 qwen3-vl:8b-instruct / 추론하는 qwen3:8b)가 이미지를 보고, 요구를 풀고, 프롬프트를 쓰고, 다시 읽습니다. 아래에 적은 분석, `.skp`, SketchUp 연결은 ‘예전 화면’(`index.html`)의 기능이고 그대로 남아 있습니다. `.skp`에서 구도를 골라 넘기는 화면은 [studio/](studio/README.md)입니다.

## 내려받아 실행하기 (Windows, Mac, 리눅스)

설치와 사용은 [설치와 사용 가이드](docs/설치와%20사용%20가이드.md)를 보세요. 판마다 되는 일과 안 되는 일도 거기에 있습니다.

- Windows 10/11: `start.bat`을 두 번 누릅니다. `setup.ps1`이 Node.js, Ollama, AI 모델을 확인하고, 빠진 것은 물어본 뒤 설치합니다.
- Mac, 리눅스: `./setup.sh`로 준비하고 `./start.sh`로 실행합니다.
- 명령: `cli.bat`(Windows), `./cli.sh`(Mac, 리눅스) 뒤에 `setup`, `start`, `stop`, `doctor`, `update`, `version`. 내용은 [cli.js](cli.js).
- Ollama나 AI 모델이 없어도 기본 모드(3D 구도, 캡처, 직접 설정, 복사)로 시작합니다. Node.js 22만 꼭 필요합니다.
- 배포 ZIP은 `python3 -I scripts/release.py`로 만듭니다. 커밋된 파일만 담고, 시험·연구 문서·Mac 앱 빌드 파일은 뺍니다.
- 이미지는 Mac에서는 Apple 모델로, Apple 모델이 없으면 Ollama 비전 모델(`qwen3-vl:8b-instruct`, [smart/eye.js](smart/eye.js))로 봅니다. `VISION=ollama`이면 Mac에서도 Ollama로 봅니다. 모델 이름은 `THINK_MODEL`, `VISION_MODEL`로 바꿀 수 있습니다.
- Windows 실행은 실제 Windows에서 확인하지 않았습니다. Windows와 같은 경로(Ollama 비전)는 Mac에서 실제 모델로 확인했고, 프롬프트 한 번에 약 2분 걸렸으며 Apple 모델보다 덜 자세했습니다.

## 배포본 만들기 (Mac 앱)

`scripts/pack.sh`를 실행하면 `dist/`에 다른 사람에게 줄 폴더와 zip이 생깁니다. Apple 칩 Mac, Xcode, Node가 필요합니다.

- `실사화 프롬프트 제작기.app`: 첫 화면이 [smart/](smart/README.md)입니다. Node와 분석기는 안에 있습니다. 받는 사람은 Ollama와 qwen3:8b(5.2GB)를 한 번 설치해야 자동 추론을 쓸 수 있습니다.
- `브라우저용.html`: [쉬운 화면](simple/README.md). 서버 없이 파일 하나로 열립니다. AI 추론은 없습니다.
- `자세한 화면.html`: 기존 화면. 이미지로 두 프롬프트를 만드는 일만 합니다.
- `사용 방법.html`: 실행 방법과 SketchUp 연결 방법. 원본은 `mac/사용방법.html`입니다.

만드는 사람의 이름, 홈 폴더 경로, 이메일, API 키 모양의 글자가 들어 있으면 만들기를 멈춥니다. Apple 개발자 인증(공증)은 받지 않아서 받는 사람이 처음 한 번 ‘그래도 열기’를 눌러야 합니다.

## 개발용 실행

`시작.command`를 더블클릭하거나 `npm start` 뒤 http://localhost:4173/smart/ 를 엽니다.

필요한 것: macOS 27과 Xcode 27, Apple Intelligence(이미지 분석), Node. `.skp` 파일을 직접 열려면 Blender 5 이상.

## 이미지 분석

| 상태 | 하는 일 | 이미지 전송 |
| --- | --- | --- |
| 사용자가 자기 OpenAI 키를 넣음 | `cloud.js`가 원본과 좌우 반전본을 Responses API로 묻습니다(`store: false`). 요금은 그 계정에 청구됩니다 | OpenAI |
| macOS 27과 Apple Intelligence | 이 Mac의 Apple 모델이 봅니다 | 없음 |
| 둘 다 없음 | 사용자가 화면 종류를 고릅니다. 건너뛰어도 프롬프트는 나옵니다 | 없음 |

키는 브라우저 화면의 변수에만 있고 저장하거나 기록하지 않습니다. 파일명으로 업종이나 대상을 정하지 않습니다.

## 화면을 넣는 세 가지 방법

1. 캡처 이미지(PNG, JPG, WebP)를 놓습니다.
2. `.skp` 파일을 놓고 앱 안의 뷰어에서 시점을 정합니다. 원본 파일은 바꾸지 않습니다.
3. SketchUp Desktop에서 시점을 정한 뒤 ‘SketchUp 현재 시점 가져오기’를 누릅니다. 아래 브리지가 연결됐을 때만 버튼이 보입니다.

그다음 ‘캡처 저장’으로 받은 PNG와 복사한 전문 프롬프트를 ChatGPT에 함께 첨부합니다.

## SketchUp 연결

앱의 서버가 [2ez4gcx/sketchup-mcp](https://github.com/2ez4gcx/sketchup-mcp)의 SketchUp 확장(`su_mcp`, 1.9.0 기준)에 `127.0.0.1:9876`으로 직접 접속합니다. Claude Desktop에 MCP를 등록했는지와는 상관없습니다.

- 보내는 명령은 `ping`, `model_info`, `export_png` 셋뿐입니다. Ruby 실행, 편집, 저장, 카메라 변경은 `sketchup.js`가 막습니다.
- 브리지 자체는 모델 편집과 Ruby 실행도 받습니다. SketchUp의 SU MCP Bridge 메뉴에서 `run_ruby`를 꺼 두세요.
- 브리지는 지금 고른 장면 이름을 주지 않아 ‘현재 시점’으로 표시합니다.
- 포트를 바꿨다면 `SKETCHUP_MCP_PORT`로 알려 줍니다.

**Mac의 실제 SketchUp에서는 아직 확인하지 않았습니다.** 개발한 Mac에는 SketchUp을 두지 않기로 해 브리지를 켜 보지 못했습니다. 브리지 문서도 macOS를 시험하지 않았다고 적었습니다. 같은 규약으로 답하는 가짜 브리지로만 시험했습니다.

캡처가 Mac 밖으로 나가는 때는 세 가지입니다. 직접 ChatGPT에 올릴 때, 사용자가 자기 OpenAI 키로 분석할 때, 그리고 Claude에게 MCP로 SketchUp 화면을 찍게 할 때(Anthropic으로 전송)입니다. 가져오기 버튼 자체는 밖으로 보내지 않습니다.

## 프롬프트 형식

전문 프롬프트는 늘 아홉 항목입니다: TASK GOAL, PRESERVE MODELING, CAMERA ANGLE, MATERIAL & TEXTURE, LIGHTING & MOOD, ADDITIONAL OR CUSTOM DETAILS, RENDERING STYLE, NEGATIVE PROMPT, OUTPUT SPEC. ‘빠른 한 줄’로 바꿀 수 있습니다.

화면에서 확인한 것과 사용자가 적은 것만 씁니다. 두 번 본 답이 다른 항목은 넣지 않고 ‘확실하지 않은 것’으로 보여 줍니다.

## 구조

| 파일 | 역할 |
| --- | --- |
| `smart/` | 첫 화면. 이미지 관찰, 의도 추론, 프롬프트 쓰기, 검토, 결과 비교와 수정 |
| `server.js` | 화면 파일, `/status`, `/analyze`, `/cloud`, `/open`, `/sketchup` |
| `cloud.js` | 사용자의 키로 OpenAI에 묻기 |
| `mac/`, `scripts/pack.sh` | Mac 앱 껍데기, 안내문, 배포본 만들기 |
| `sketchup.js` | SketchUp 브리지 접속 |
| `vision/` | Apple 모델로 이미지를 보는 Swift 프로그램 |
| `skp/` | `.skp` 읽기(openskp 1.10.0, MIT) |
| `viewer.js` | `.skp` 시점 뷰어 |
| `engine.js` | 요청 해석과 프롬프트 |
| `library.js`, `rules.js` | 프리셋, 규칙과 근거 |
| `app.js` | 화면 |

`npm test`로 시험하고, `npm run docs`로 `docs/rules.md`를 다시 만듭니다.

## 한계

- 이미지 생성 결과가 원본과 픽셀까지 같거나 글자가 정확하다고 보장할 수 없습니다.
- 뷰어는 그림자, 배경색, 선 스타일, 치수, 단면을 SketchUp과 똑같이 그리지 않습니다.
- 예전 화면은 새로고침하면 작업이 사라집니다. 첫 화면(smart)은 남습니다.
- 배포본은 홈 폴더 읽기와 외부 인터넷을 막고 빈 홈 폴더로 실행해 확인했습니다(Chromium). 이미지 한 장으로 두 프롬프트를 만들고 복사하는 흐름, 분석기와 Blender가 없는 경우, 가짜 OpenAI 서버와 가짜 브리지까지입니다.
- 확인하지 않은 것: 실제 OpenAI 키로 하는 분석, 다른 사람의 Mac과 Windows, 내려받은 앱을 ‘그래도 열기’로 처음 여는 과정, 실제 SketchUp Desktop 연결, 실제 이미지 생성 결과, Safari와 Firefox, 실제 휴대폰, 스크린 리더.
