> **로컬 시험판 2.4.0-preview.3** · [사진 복사와 결과 비교 안내](docs/빠른%20시작.md) · 아래 배포 링크와 화면 예시는 기존 2.3.0입니다.

<img src="docs/readme/hero.png" alt="실사화 프롬프트 제작기. 왼쪽에 제목과 소개, 오른쪽에 데모 모델 견본 열람실을 눈높이에서 캡처한 흑백 장면, 아래에 모델 크기와 카메라 값을 적은 표제란." width="100%">

# 실사화 프롬프트 제작기

건축·인테리어 모델링 화면을 ChatGPT로 실사화할 때 붙여 넣을 프롬프트를 씁니다.
SketchUp 모델을 열어 구도를 고르고, 우리말로 바라는 점을 적으면 이 컴퓨터 안의 AI가 장면을 보고 무엇을 지키고 무엇을 바꿀지 정해 영어 프롬프트를 만듭니다.
이미지를 만들거나 고치지는 않습니다. 실사화는 각자의 ChatGPT에서 합니다. API 키, 가입, 유료 서비스가 필요 없습니다.

| 받기 | 주소 | 상태 |
| --- | --- | --- |
| macOS (Apple 칩) | [photoreal-prompt-maker-2.3.0-macos.zip](https://github.com/yeyiwon/photoreal-prompt-maker/releases/download/v2.3.0/photoreal-prompt-maker-2.3.0-macos.zip) | 설치부터 실행까지 확인 |
| Windows 10/11 | [photoreal-prompt-maker-2.3.0-windows.zip](https://github.com/yeyiwon/photoreal-prompt-maker/releases/download/v2.3.0/photoreal-prompt-maker-2.3.0-windows.zip) | **미검증**. 실제 Windows에서 실행해 보지 않았습니다 |
| 웹에서 써 보기 | [photoreal-prompt-maker.vercel.app](https://photoreal-prompt-maker.vercel.app) | AI 없는 판. 3D 구도, 캡처, 직접 설정만 |

모든 판은 [v2.3.0 Release](https://github.com/yeyiwon/photoreal-prompt-maker/releases/tag/v2.3.0)에 있습니다. 저장소가 비공개라 초대받은 계정으로 로그인해야 받을 수 있습니다.

## 사용 흐름

<img src="docs/readme/flow.png" alt="사용 흐름 다섯 단계: 1 모델 열기, 2 구도 잡기, 3 바라는 점 적기, 4 프롬프트 받기, 5 ChatGPT에서 실사화. 1, 2단계와 직접 설정은 AI 없이 되고, 자동 추론에는 AI가 필요하며, 5단계는 이 프로그램 밖에서 합니다." width="100%">

## 화면

아래 화면은 모두 상자로만 만든 데모 모델 ‘견본 열람실’(12 × 8 m, 천장 4.2 m)로 찍었습니다. 개인 모델이나 실제 프로젝트 파일은 쓰지 않았습니다.

### 3D 화면에서 구도 잡기

<img src="docs/readme/studio.png" alt="3D 화면. 견본 열람실 안을 눈높이 1.6 m, 시야각 50°로 보고 있고, 오른쪽에 카메라, 저장할 이미지, 사진 조정 칸이 있습니다." width="100%">

`.skp`나 `.glb`를 열고 걷기 모드로 들어가 시야각, 눈높이, 노출을 정합니다. ‘이 구도로 프롬프트 만들기’를 누르면 캡처가 프롬프트 화면으로 넘어갑니다. 여기까지는 AI가 필요 없습니다.

### 자동 추론으로 프롬프트 받기

<img src="docs/readme/result.png" alt="프롬프트 화면. 왼쪽에 넘겨받은 캡처, 오른쪽에 장면 요약과 영어 프롬프트, 프롬프트 복사 버튼, 결과 올려서 고치기 버튼이 있습니다." width="100%">

“늦은 오후 햇빛이 창으로 길게 들어오게. 책장과 책 배치는 그대로”라고 적고 만든 결과입니다. M5 Pro Mac에서 80초 걸렸습니다.

맨 위의 장면 요약은 AI가 쓴 것이라 틀릴 수 있습니다. 이 화면에서도 눈높이로 본 장면을 “위에서 내려다본 모습”이라고 적었습니다. 이번에는 영어 프롬프트 본문에 이 설명이 들어가지 않았고, 본문은 캡처(이미지 1)를 그대로 따르라고 씁니다. 다만 늘 그렇다고 보장하지는 않으니, 붙여 넣기 전에 본문을 한 번 읽어 보세요.

<table>
  <tr>
    <td width="33%" valign="top"><img src="docs/readme/korean.png" alt="같은 프롬프트를 한국어로 본 화면." width="100%"></td>
    <td width="33%" valign="top"><img src="docs/readme/direct.png" alt="직접 설정 화면. 빛, 창, 밝기, 반사를 버튼으로 고릅니다." width="100%"></td>
    <td width="33%" valign="top"><img src="docs/readme/judge.png" alt="이렇게 판단했습니다 칸. 요구를 어떻게 반영했는지, 꼭 지킬 것, 사실감을 높일 곳, 나오기 쉬운 실수가 적혀 있습니다." width="100%"></td>
  </tr>
  <tr>
    <td valign="top"><b>한국어로 보기</b><br>뜻을 확인하는 용도입니다. 이미지 생성으로 시험한 것은 영어 문장이라 붙여 넣을 때는 영어를 권합니다.</td>
    <td valign="top"><b>직접 설정</b><br>AI 없이 빛, 창 방향, 밝기, 반사를 골라 시험에서 가장 안정적이던 문장에 더합니다. 이미지 내용은 반영하지 않습니다.</td>
    <td valign="top"><b>판단 근거</b><br>요구를 어떻게 반영했는지, 무엇을 지키는지, 어디서 실수가 나기 쉬운지 보여 줍니다.</td>
  </tr>
</table>

ChatGPT가 만든 결과 이미지를 올리면, 원본과 비교해 달라진 곳을 고치라는 프롬프트를 씁니다(‘결과 올려서 고치기’).

## 시스템 구성

<img src="docs/readme/architecture.png" alt="시스템 구성 단면도. 이 컴퓨터 안은 브라우저, 로컬 서버, 엔진 세 층입니다. 엔진은 이미지 보기, 요구 이해, 지킬 것 추론(AI)과 프롬프트 쓰기, 빠진 조건 검사(규칙) 다섯 단계입니다. 밖에는 사용자가 직접 붙여 넣는 ChatGPT와, 브라우저에서 .skp를 처음 읽을 때 받는 jsDelivr의 Pyodide가 있습니다. 웹판은 브라우저 층만 올린 정적 사이트입니다." width="100%">

- 프롬프트는 다섯 단계로 만듭니다. 앞의 셋(이미지 보기, 요구 이해, 지킬 것 추론)은 AI가 하고, 뒤의 둘(프롬프트 쓰기, 빠진 조건 검사)은 미리 시험한 문장과 규칙으로 합니다. AI가 프롬프트 문장을 직접 지어내지 않게 하려는 구조입니다.
- 이미지와 모델 파일은 이 컴퓨터 안의 모델에만 보냅니다. 서버는 이미지를 저장하지 않습니다.
- 밖으로 나가는 연결은 두 가지입니다. 사용자가 직접 ChatGPT에 붙여 넣는 것, 그리고 Blender가 없는 컴퓨터(Windows 등)에서 `.skp`를 처음 읽을 때 jsDelivr에서 Pyodide(약 10MB)를 한 번 받는 것입니다. 이때도 모델 파일은 보내지 않습니다.

## 기술 스택

| 부분 | 쓰는 것 |
| --- | --- |
| 화면 | HTML, CSS, JavaScript. 프레임워크 없음 |
| 3D 화면 | three.js r187 (저장소에 포함) |
| 로컬 서버 | Node.js 22. 외부 npm 패키지 없음 |
| 이미지 보기 | Mac: Apple Vision과 Foundation Models (Swift). 그 밖: Ollama `qwen3-vl:8b-instruct` |
| 요구 이해, 추론, 한국어 보기 | Ollama `qwen3:8b` |
| `.skp` 읽기 | openskp (MIT). Mac은 Blender 5의 Python, Blender가 없으면 브라우저 안 Pyodide |
| 실행 스크립트 | bash (macOS, 리눅스), PowerShell 5.1 (Windows) |
| 웹판 | Vercel 정적 배포 |

## 판마다 되는 일

| 기능 | AI 있음 | AI 없음 (기본 모드) | 웹 |
| --- | --- | --- | --- |
| `.skp`, `.glb` 열기, 3D 탐색, 구도, 캡처 | 됨 | 됨 | 됨 |
| 이미지 직접 올리기 | 됨 | 됨 | 됨 |
| 직접 설정 프롬프트, 편집, 복사 | 됨 | 됨 | 됨 |
| 바라는 점을 읽고 프롬프트 자동 생성 | 됨 | 안 됨 | 안 됨 |
| 한국어로 보기 | 됨 | 안 됨 | 안 됨 |
| 결과 이미지로 수정 프롬프트 | 됨 | 안 됨 | 안 됨 |

## 내려받아 실행하기 (Windows, Mac, 리눅스)

설치와 사용은 [설치와 사용 가이드](docs/설치와%20사용%20가이드.md)를 보세요. 판마다 되는 일과 안 되는 일도 거기에 있습니다.

1. 위 표에서 컴퓨터에 맞는 ZIP을 받아 원하는 폴더에 풉니다.
2. 준비 스크립트를 실행합니다. 빠진 것은 하나씩 물어보고, `y`를 누른 것만 설치합니다.
3. 실행하면 브라우저가 열립니다.

- Windows 10/11: `start.bat`을 두 번 누릅니다. `setup.ps1`이 Node.js, Ollama, AI 모델을 확인하고, 빠진 것은 물어본 뒤 설치합니다.
- Mac, 리눅스: `./setup.sh`로 준비하고 `./start.sh`로 실행합니다.
- 명령: `cli.bat`(Windows), `./cli.sh`(Mac, 리눅스) 뒤에 `setup`, `start`, `stop`, `doctor`, `update`, `version`. 내용은 [cli.js](cli.js).
- Ollama나 AI 모델이 없어도 기본 모드(3D 구도, 캡처, 직접 설정, 복사)로 시작합니다. Node.js 22만 꼭 필요합니다.
- AI 모델은 필요한 것만 받습니다. 글 쓰는 `qwen3:8b`(5.2GB), 그리고 Windows와 Apple 모델을 못 쓰는 Mac은 이미지를 보는 `qwen3-vl:8b-instruct`(6.2GB)도 받습니다.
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

`npm test`로 시험하고, `npm run docs`로 `docs/rules.md`를 다시 만듭니다.

## 예전 화면

첫 화면은 [smart/](smart/README.md)이고, `.skp`에서 구도를 골라 넘기는 화면은 [studio/](studio/README.md)입니다. 아래의 이미지 분석, `.skp`, SketchUp 연결은 ‘예전 화면’(`index.html`)의 기능이고 그대로 남아 있습니다.

### 이미지 분석

| 상태 | 하는 일 | 이미지 전송 |
| --- | --- | --- |
| 사용자가 자기 OpenAI 키를 넣음 | `cloud.js`가 원본과 좌우 반전본을 Responses API로 묻습니다(`store: false`). 요금은 그 계정에 청구됩니다 | OpenAI |
| macOS 27과 Apple Intelligence | 이 Mac의 Apple 모델이 봅니다 | 없음 |
| 둘 다 없음 | 사용자가 화면 종류를 고릅니다. 건너뛰어도 프롬프트는 나옵니다 | 없음 |

키는 브라우저 화면의 변수에만 있고 저장하거나 기록하지 않습니다. 파일명으로 업종이나 대상을 정하지 않습니다.

### 화면을 넣는 세 가지 방법

1. 캡처 이미지(PNG, JPG, WebP)를 놓습니다.
2. `.skp` 파일을 놓고 앱 안의 뷰어에서 시점을 정합니다. 원본 파일은 바꾸지 않습니다.
3. SketchUp Desktop에서 시점을 정한 뒤 ‘SketchUp 현재 시점 가져오기’를 누릅니다. 아래 브리지가 연결됐을 때만 버튼이 보입니다.

그다음 ‘캡처 저장’으로 받은 PNG와 복사한 전문 프롬프트를 ChatGPT에 함께 첨부합니다.

### SketchUp 연결

앱의 서버가 [2ez4gcx/sketchup-mcp](https://github.com/2ez4gcx/sketchup-mcp)의 SketchUp 확장(`su_mcp`, 1.9.0 기준)에 `127.0.0.1:9876`으로 직접 접속합니다. Claude Desktop에 MCP를 등록했는지와는 상관없습니다.

- 보내는 명령은 `ping`, `model_info`, `export_png` 셋뿐입니다. Ruby 실행, 편집, 저장, 카메라 변경은 `sketchup.js`가 막습니다.
- 브리지 자체는 모델 편집과 Ruby 실행도 받습니다. SketchUp의 SU MCP Bridge 메뉴에서 `run_ruby`를 꺼 두세요.
- 브리지는 지금 고른 장면 이름을 주지 않아 ‘현재 시점’으로 표시합니다.
- 포트를 바꿨다면 `SKETCHUP_MCP_PORT`로 알려 줍니다.

**Mac의 실제 SketchUp에서는 아직 확인하지 않았습니다.** 개발한 Mac에는 SketchUp을 두지 않기로 해 브리지를 켜 보지 못했습니다. 브리지 문서도 macOS를 시험하지 않았다고 적었습니다. 같은 규약으로 답하는 가짜 브리지로만 시험했습니다.

캡처가 Mac 밖으로 나가는 때는 세 가지입니다. 직접 ChatGPT에 올릴 때, 사용자가 자기 OpenAI 키로 분석할 때, 그리고 Claude에게 MCP로 SketchUp 화면을 찍게 할 때(Anthropic으로 전송)입니다. 가져오기 버튼 자체는 밖으로 보내지 않습니다.

### 프롬프트 형식 (예전 화면)

전문 프롬프트는 늘 아홉 항목입니다: TASK GOAL, PRESERVE MODELING, CAMERA ANGLE, MATERIAL & TEXTURE, LIGHTING & MOOD, ADDITIONAL OR CUSTOM DETAILS, RENDERING STYLE, NEGATIVE PROMPT, OUTPUT SPEC. ‘빠른 한 줄’로 바꿀 수 있습니다.

화면에서 확인한 것과 사용자가 적은 것만 씁니다. 두 번 본 답이 다른 항목은 넣지 않고 ‘확실하지 않은 것’으로 보여 줍니다.

## 구조

| 파일 | 역할 |
| --- | --- |
| `smart/` | 첫 화면. 이미지 관찰, 의도 추론, 프롬프트 쓰기, 검토, 결과 비교와 수정 |
| `studio/` | 3D 화면. `.skp`, `.glb` 열기, 걷기, 구도, 캡처 |
| `cli.js`, `setup.sh`, `start.sh`, `setup.ps1`, `start.bat` | 실행 명령과 OS별 준비·실행 스크립트 |
| `server.js` | 화면 파일, `/status`, `/analyze`, `/cloud`, `/open`, `/sketchup` |
| `cloud.js` | 사용자의 키로 OpenAI에 묻기 |
| `mac/`, `scripts/pack.sh` | Mac 앱 껍데기, 안내문, 배포본 만들기 |
| `scripts/release.py` | macOS, Windows 배포 ZIP 만들기 |
| `sketchup.js` | SketchUp 브리지 접속 |
| `vision/` | Apple 모델로 이미지를 보는 Swift 프로그램 |
| `skp/` | `.skp` 읽기(openskp 1.10.0, MIT) |
| `viewer.js` | `.skp` 시점 뷰어 |
| `engine.js` | 요청 해석과 프롬프트 |
| `library.js`, `rules.js` | 프리셋, 규칙과 근거 |
| `app.js` | 화면 |
| `docs/readme/` | 이 문서의 그림. 데모 모델로 찍은 화면과 도판 |

## 한계

- 이미지 생성 결과가 원본과 픽셀까지 같거나 글자가 정확하다고 보장할 수 없습니다.
- 이 프로그램이 쓴 프롬프트로 ChatGPT에서 실제 이미지를 만들어 실사화 품질을 확인하지는 않았습니다.
- AI의 장면 요약은 틀릴 수 있습니다. 데모 캡처에서 눈높이 장면을 “위에서 내려다본 모습”으로 적었고, 천장이 없는 모델은 하늘이 보여 바깥 공간으로 읽은 적이 있습니다.
- Windows에서는 실행해 보지 않았습니다. 설치와 실행이 된다고 보장하지 않습니다.
- 뷰어는 그림자, 배경색, 선 스타일, 치수, 단면을 SketchUp과 똑같이 그리지 않습니다.
- 예전 화면은 새로고침하면 작업이 사라집니다. 첫 화면(smart)은 남습니다.
- 배포본은 홈 폴더 읽기와 외부 인터넷을 막고 빈 홈 폴더로 실행해 확인했습니다(Chromium). 이미지 한 장으로 두 프롬프트를 만들고 복사하는 흐름, 분석기와 Blender가 없는 경우, 가짜 OpenAI 서버와 가짜 브리지까지입니다.
- 확인하지 않은 것: 실제 OpenAI 키로 하는 분석, 다른 사람의 Mac과 Windows, 내려받은 앱을 ‘그래도 열기’로 처음 여는 과정, 실제 SketchUp Desktop 연결, 실제 이미지 생성 결과, Safari와 Firefox, 실제 휴대폰, 스크린 리더.
