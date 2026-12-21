# 건축 실사화 기술 조사

2026-12-20에 공식 문서와 모델 배포 페이지를 확인했습니다. 출처 링크가 없는 설명은 일반적인 기술 지식입니다. **이번 단계에서 직접 실행해 본 모델은 없습니다.**

## 먼저 구분할 것

### ChatGPT에 이미지를 첨부해 조절할 수 있는 것

[OpenAI 프롬프트 가이드](https://developers.openai.com/api/docs/guides/image-prompting)와 [ChatGPT 이미지 도움말](https://help.openai.com/en/articles/11084440-images-in-chatgpt) 기준입니다.

- 무엇을 바꾸고 무엇을 지킬지 글로 지시
- 이미지마다 번호와 역할 지정
- 화면 비율
- 한 부분을 짚어 고치기. 단, 고른 영역 밖까지 바뀔 수 있다고 안내합니다
- 앞 결과를 다시 넣고 한 가지씩 수정

### ChatGPT로는 할 수 없고 별도 이미지 엔진이 필요한 것

- 깊이, 윤곽선, 법선, 영역 지도를 **구조 조건으로 강제**하기
- 시드 고정으로 같은 결과 다시 만들기
- 원본을 얼마나 바꿀지 숫자로 정하기
- 마스크 밖의 픽셀을 그대로 유지하기. 공식 가이드도 픽셀까지 같아야 하면 결과를 원본에 합성하라고 안내합니다

확인한 문서에는 깊이 지도, 시드, 구조 조건을 넣는 방법이 없었습니다. 깊이 지도를 참고 이미지로 첨부할 수는 있지만 강제 조건이 아니며 효과도 확인하지 않았습니다. 렌즈 수치도 공식 가이드는 정확한 물리 재현이 아니라 분위기 단서라고 설명합니다.

**프롬프트는 구조가 바뀔 가능성을 줄일 뿐, 보존을 보장하지 못합니다.**

## 기술별 검토

우선순위는 지금 프로젝트에 넣을 순서입니다. 1은 다음 단계, 2는 시험 뒤 결정, 3은 별도 엔진을 쓰기로 할 때, 4는 지금 불필요입니다.

| 기술 | 해결하는 문제 | 한계 | 현재 프로젝트와의 관계 | 우선순위 |
| --- | --- | --- | --- | --- |
| Image-to-Image | 원본을 바탕으로 사진 같은 화면 만들기 | 많이 바꿀수록 사실적이지만 구조도 바뀜 | ChatGPT에서 사용자가 실행 | 사용 중 |
| Image Editing | 지정한 것만 바꾸기 | 영역 밖도 바뀔 수 있음 | 전문 프롬프트의 기본 방식 | 사용 중 |
| Structure Preservation | 배치와 윤곽 유지 | 글만으로는 보장 불가 | V2 프롬프트의 중심 | 1 |
| Geometry Preservation | 벽, 기둥, 천장, 개구부의 치수와 각도 유지 | 위와 같고 더 엄격함 | 확인 목록과 비교 화면으로 보완 | 1 |
| Canny | 밝기 경계로 윤곽선 추출 | 재질 무늬도 선으로 잡음 | 비교 화면에 비슷한 윤곽 검사(Sobel)를 직접 구현. 라이브러리 불필요 | 1 |
| Line Art | SketchUp 선을 구조 조건으로 사용 | 실제 줄눈과 그림용 선을 구분하지 못함 | 별도 엔진에서만 강제 조건이 됨 | 3 |
| Depth Estimation | 사진 한 장에서 앞뒤 관계 추정 | 추정값이며 얇은 부재와 유리에 약함 | `.skp`가 있으면 추정하지 않고 계산할 수 있음 | 3 |
| Depth Map | 앞뒤 관계를 구조 조건으로 전달 | ChatGPT에는 강제 조건으로 넣을 수 없음 | 별도 엔진에서만 의미 있음 | 3 |
| Surface Normal Map | 면의 방향 유지 | 얇은 선과 색은 담지 못함 | `.skp`에서 계산 가능. 별도 엔진용 | 3 |
| Semantic Segmentation | 벽, 바닥, 천장, 가구 영역 나누기 | SketchUp 화면은 사진과 달라 정확도를 모름 | 영역 선택을 도울 수 있음 | 2 |
| Material Segmentation | 마감재별 영역 나누기 | 모델링 색만으로 재질을 알 수 없음 | 사용자가 직접 고르는 편이 확실함 | 4 |
| ControlNet | 선, 깊이, 법선, 영역으로 생성 구조 제어 | 픽셀 일치는 보장하지 않음. 설치와 설정이 필요 | 구조 보존이 부족할 때 가장 직접적인 대안 | 3 |
| OpenCV.js | 브라우저에서 윤곽선, 정렬, 왜곡 계산 | 지금 필요한 기능에 비해 큼 | 윤곽 검사는 몇십 줄로 해결 | 4 |
| WebAssembly | 무거운 계산을 브라우저에서 실행 | GPU보다 느림 | 로컬 분석을 넣을 때의 기본 실행 방식 | 2 |
| WebGPU | 브라우저에서 GPU 사용 | 모든 브라우저에서 지원되지 않음 | 있으면 쓰고 없으면 WebAssembly로 | 2 |
| ONNX Runtime Web | 브라우저에서 분석 모델 실행 | 파일 하나짜리 버전에서는 모델 파일을 읽지 못함 | 깊이나 영역 분석을 넣을 때 후보 | 2 |
| 로컬 VLM | 이미지를 보고 글로 설명 | 작은 모델은 개수와 위치를 자주 틀림 | 지금 Apple 모델도 구조를 놓침. 사람 확인을 대신할 수 없음 | 2 |
| ComfyUI | 위 제어를 연결해 로컬에서 실사화 | 설치, 모델 받기, GPU가 필요 | 제작기에 합치지 말고 별도 선택 사항으로 | 3 |

## 실행 조건, 비용, 라이선스, 자료 보호

| 기술 | 브라우저 실행 | 기기와 용량 | 비용 | 라이선스 | 설계자료 |
| --- | --- | --- | --- | --- | --- |
| ChatGPT 편집(I2I, Image Editing) | 웹 서비스 | 인터넷과 계정 | 요금제별 한도 | 서비스 약관 | OpenAI로 전송 |
| OpenAI 이미지 API | 서버 필요 | 인터넷과 키 | 이미지 출력 100만 토큰당 30달러. 장당 가격은 문서에 없음 | 서비스 약관 | OpenAI로 전송 |
| 프롬프트와 확인 목록(구조·형태 보존) | 가능 | 추가 용량 거의 없음 | 무료 | 직접 작성 | 기기 안 |
| Sobel, Canny, Line Art | 가능 | 일반 컴퓨터 | 무료 | 직접 구현 시 없음 | 기기 안 |
| 깊이 추정과 깊이 지도: [Depth Anything V2 Small](https://huggingface.co/onnx-community/depth-anything-v2-small) | 가능. 공식 예제 있음 | 모델 19~99MB | 무료 | [Apache-2.0](https://huggingface.co/depth-anything/Depth-Anything-V2-Small) | 기기 안 |
| 법선 지도 | `.skp` 뷰어에서 계산 가능 | 추가 모델 없음 | 무료 | 직접 구현 시 없음 | 기기 안 |
| 영역 분할: [SegFormer-b0](https://huggingface.co/nvidia/segformer-b0-finetuned-ade-512-512) | 가능할 것으로 보임. 시험 안 함 | 매개변수 375만 개 | 무료 | NVIDIA 별도 조건. **상업 이용 전 확인 필요** | 기기 안 |
| 재질 분할 | 적합한 공개 모델을 확인하지 못함 | 미확인 | 미확인 | 미확인 | 기기 안 가능 |
| [ControlNet](https://github.com/lllyasviel/ControlNet) | 부적합 | NVIDIA 8GB용 절약 모드 안내가 있음 | 로컬은 무료 | Apache-2.0. 함께 쓰는 생성 모델은 별도 | 로컬이면 기기 안 |
| [FLUX.1 Depth](https://huggingface.co/black-forest-labs/FLUX.1-Depth-dev), [Canny](https://huggingface.co/black-forest-labs/FLUX.1-Canny-dev) | 부적합 | 120억 매개변수. 고성능 GPU 필요 | 로컬은 무료 | **비상업 라이선스.** 결과물 이용 조건은 따로 확인 필요 | 로컬이면 기기 안 |
| [Qwen-Image-Edit-2511](https://huggingface.co/Qwen/Qwen-Image-Edit-2511) | 부적합 | 200억 매개변수 | 로컬은 무료 | Apache-2.0 | 로컬이면 기기 안 |
| OpenCV.js | 가능 | 용량 미확인(공식 사이트 접근 차단) | 무료 | 이번에 확인하지 못함 | 기기 안 |
| WebAssembly | 주요 브라우저 가능 | 메모리 최대 4GB | 무료 | 웹 표준 | 기기 안 |
| [WebGPU](https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API) | 일부 브라우저. 보안 연결 필요 | 지원 GPU | 무료 | 웹 표준 | 기기 안 |
| [ONNX Runtime Web](https://onnxruntime.ai/docs/tutorials/web/) | 가능. 전체 연산은 WebAssembly만 지원 | [파일 2GB 안팎 제한](https://onnxruntime.ai/docs/tutorials/web/large-models.html) | 무료 | 이번에 확인하지 못함 | 기기 안 |
| 로컬 VLM: [SmolVLM-256M](https://huggingface.co/HuggingFaceTB/SmolVLM-256M-Instruct) | ONNX 파일이 있어 가능할 것으로 보임 | GPU 메모리 1GB 미만 | 무료 | Apache-2.0 | 기기 안 |
| [ComfyUI](https://github.com/comfyanonymous/ComfyUI) | 로컬 서버 화면 | Windows, Mac, Linux. 최소 VRAM 4GB와 RAM 8GB라고 안내. 큰 모델은 훨씬 더 필요 | 무료 | GPL-3.0. 앱에 넣어 배포하면 의무가 생길 수 있음 | 오프라인 가능 |

## 브라우저 버전의 큰 제약

파일을 더블클릭해 여는 `브라우저용.html`에서는 브라우저가 [옆에 있는 파일 읽기를 막습니다](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS/Errors/CORSRequestNotHttp). 따라서 AI 분석 모델을 넣으려면 둘 중 하나가 필요합니다.

1. 웹 주소로 제공하기. 모델은 첫 방문 때 받고 이미지는 기기 안에서 처리합니다.
2. 모델을 HTML 안에 넣기. 가장 작은 깊이 모델만 넣어도 파일이 약 25MB가 됩니다(19.1MB를 글자로 바꾼 계산값).

## 프롬프트 연구에서 참고한 것

- 부정문과 세 개를 넘는 개수를 이미지 모델이 자주 어긴다는 연구가 있습니다([Conwell 외](https://arxiv.org/html/2411.17066v1), [NegT2IBench](https://arxiv.org/pdf/2610.03084), [T2I-NSI](https://arxiv.org/pdf/2611.09304)). 검색 결과의 요약만 확인했고, **글로 새 이미지를 만드는 실험**이라 이미지 편집에도 그대로 맞는지는 모릅니다.
- SketchUp 화면을 사진으로 바꾸는 작업의 공개 평가 기준은 찾지 못했습니다. 그래서 [QUALITY_BENCHMARK.md](QUALITY_BENCHMARK.md)를 따로 만들었습니다.

## 판단

1. 무료로 바로 효과를 볼 수 있는 것은 사람이 확인한 구조 목록, 새 프롬프트, 원본과 결과의 비교입니다. 모두 브라우저 안에서 됩니다.
2. 깊이와 영역 분석 모델은 브라우저에 넣을 수 있지만 ChatGPT가 조건으로 받지 못해 지금은 이득이 작습니다.
3. 비교 시험에서 프롬프트만으로 구조가 계속 바뀐다면, 다음 선택지는 문장을 더 고치는 것이 아니라 ControlNet 계열 엔진입니다.
