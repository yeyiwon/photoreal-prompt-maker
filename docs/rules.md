# 프롬프트 규칙과 근거

`rules.js`에서 자동으로 만든 문서입니다. 직접 고치지 말고 `npm run docs`를 실행하세요. 공식 문서 확인일: 2026-12-19

영상 시각 뒤의 “화면”은 자막뿐 아니라 해당 장면도 직접 본 구간입니다. 나머지는 자막으로만 확인했습니다.

## 이미지는 번호와 역할로 부른다

- 줄이려는 문제: 참고 이미지의 배경이나 물체가 결과에 섞이는 문제
- 쓰는 때: 이미지가 한 장 이상일 때 항상
- 영상에서 확인: [영상 B 4:58–5:04](https://www.youtube.com/watch?v=j64mp7UmsCI&t=298s), [영상 B 6:38–6:54](https://www.youtube.com/watch?v=j64mp7UmsCI&t=398s)
- 공식 문서에서 확인: [OpenAI · Image prompting](https://developers.openai.com/api/docs/guides/image-prompting), [ChatGPT 도움말 · Image Inputs FAQ](https://help.openai.com/en/articles/8400551-chatgpt-image-inputs-faq)
- 범위: 모든 도구
- 참고: ChatGPT는 원본 파일명을 처리하지 않는다고 안내하므로 파일명은 프롬프트 밖의 첨부 목록에만 적는다.
- 앱에서 확인: 서점 12장에서 순서와 역할을 바꿔 번호 갱신 확인

## 고정할 구조를 항목별로 적는다

- 줄이려는 문제: 카메라, 가구 수, 개구부가 바뀌는 문제
- 쓰는 때: 기본값. 요청에서 바꾸라고 한 항목은 고정 목록에서 뺀다
- 영상에서 확인: [영상 A 7:10–8:44](https://www.youtube.com/watch?v=Qz9K-SylMCc&t=430s), [영상 B 8:44–9:00](https://www.youtube.com/watch?v=j64mp7UmsCI&t=524s) 화면
- 공식 문서에서 확인: [OpenAI · Image prompting](https://developers.openai.com/api/docs/guides/image-prompting)
- 범위: 문장은 모든 도구, 가중치와 depth/edge 제어는 해당 기능이 있는 도구만
- 참고: 영상의 (Zero deformation:1.4) 같은 가중치 표기는 ControlNet 계열 문법이라고 영상에서도 설명한다. 세 대상 도구의 문서에는 없어서 쓰지 않는다.
- 앱에서 확인: 5개 대상에서 고정 문구 출력, 시점 변경 요청에서 구도 고정 해제

## 원본에 없는 요소를 만들지 않게 한다

- 줄이려는 문제: 프롬프트에 적힌 창이나 도로가 원본에 없는데 새로 생기는 문제
- 쓰는 때: 항상. 요청에 창, 문, 도로, 조명 기구가 나오면 화면에서도 확인을 요청
- 영상에서 확인: [영상 A 14:45–16:39](https://www.youtube.com/watch?v=Qz9K-SylMCc&t=885s) 화면, [영상 C 5:30–5:47](https://www.youtube.com/watch?v=l2RwDqbTrCo&t=330s) 화면
- 공식 문서에서 확인: [OpenAI · Image prompting](https://developers.openai.com/api/docs/guides/image-prompting)
- 범위: 모든 도구
- 참고: 영상 A는 정면에 창이 없는 방에 “정면 창에는 바다 배경”을 요청하자 창이 새로 생긴 결과를 보여준다.
- 앱에서 확인: “정면 창에 바다 배경” 요청에서 경고와 방지 문구 확인

## 중요한 조건을 앞에, 한 번만 적는다

- 줄이려는 문제: 같은 재질이나 구도를 여러 번 다르게 적어 모델이 혼동하는 문제
- 쓰는 때: 항상
- 영상에서 확인: [영상 A 13:31–13:55](https://www.youtube.com/watch?v=Qz9K-SylMCc&t=811s) 화면, [영상 A 18:35–19:02](https://www.youtube.com/watch?v=Qz9K-SylMCc&t=1115s)
- 공식 문서에서 확인: 없음
- 범위: 모든 도구
- 참고: 영상 제작자의 실무 의견이다. 같은 줄이 두 번 나오지 않는지는 자동 테스트로 확인한다.
- 앱에서 확인: 모든 케이스에서 중복 줄 0개

## 빛은 방향, 확산, 그림자로 적는다

- 줄이려는 문제: 밝기만 올라가고 평면적으로 보이는 문제
- 쓰는 때: 전체 실사화, 조명 변경
- 영상에서 확인: [영상 A 9:56–10:14](https://www.youtube.com/watch?v=Qz9K-SylMCc&t=596s), [영상 C 1:55–2:03](https://www.youtube.com/watch?v=l2RwDqbTrCo&t=115s)
- 공식 문서에서 확인: [OpenAI · Image prompting](https://developers.openai.com/api/docs/guides/image-prompting)
- 범위: 모든 도구. Firefly는 Relight 패널로도 조정 가능
- 앱에서 확인: 흐린 날 외관, 기존 사진 조명 변경

## 재질을 교체하지 않고 표면 반응을 바꾼다

- 줄이려는 문제: 바닥재 크기나 무늬 배율이 어긋나고 플라스틱처럼 보이는 문제
- 쓰는 때: 전체 실사화, 재질 변경
- 영상에서 확인: [영상 A 8:44–9:46](https://www.youtube.com/watch?v=Qz9K-SylMCc&t=524s), [영상 A 12:46–13:20](https://www.youtube.com/watch?v=Qz9K-SylMCc&t=766s)
- 공식 문서에서 확인: [OpenAI · Image prompting](https://developers.openai.com/api/docs/guides/image-prompting)
- 범위: 모든 도구
- 앱에서 확인: 가구의 목재와 패브릭만 실사화

## 카메라는 원본 이미지가 정한다

- 줄이려는 문제: 초점거리 지시가 원본 구도와 충돌하는 문제
- 쓰는 때: 구도가 고정되어 있을 때
- 영상에서 확인: [영상 A 10:39–11:08](https://www.youtube.com/watch?v=Qz9K-SylMCc&t=639s)
- 공식 문서에서 확인: [OpenAI · Image prompting](https://developers.openai.com/api/docs/guides/image-prompting)
- 범위: 모든 도구
- 참고: OpenAI는 카메라 수치를 외관에 대한 단서로 설명하며 물리적 재현을 보장하지 않는다.
- 앱에서 확인: 구도 고정 상태의 모든 출력에 mm, f/ 값이 없음

## 모델링 구분색을 마감으로 읽지 않게 한다

- 줄이려는 문제: 레이어 색이 실제 금색이나 파란색 마감으로 렌더되는 문제
- 쓰는 때: 세부 옵션에서 “원본 색은 임시 구분색”을 켰을 때
- 영상에서 확인: [영상 C 2:20–2:43](https://www.youtube.com/watch?v=l2RwDqbTrCo&t=140s) 화면
- 공식 문서에서 확인: 없음
- 범위: 모든 도구
- 앱에서 확인: 옵션을 켜면 색상 고정이 빠지고 구분색 문구가 들어감

## 참고 이미지에서 가져올 것만 적는다

- 줄이려는 문제: 참고 사진의 배치나 물체까지 따라오는 문제
- 쓰는 때: 조명·스타일, 재질, 구도, 진열 참고가 있을 때
- 영상에서 확인: [영상 B 4:43–5:40](https://www.youtube.com/watch?v=j64mp7UmsCI&t=283s), [영상 C 2:43–3:01](https://www.youtube.com/watch?v=l2RwDqbTrCo&t=163s)
- 공식 문서에서 확인: [OpenAI · Image prompting](https://developers.openai.com/api/docs/guides/image-prompting)
- 범위: 문장은 모든 도구. Firefly의 참고 이미지 지원은 선택한 모델에 따라 다름
- 참고: 영상 C의 첫 시도(4:18~4:35)는 참고 이미지의 푸른 분위기가 일부 빠졌다. 참고 이미지는 결과를 보장하지 않는다.
- 앱에서 확인: 서점 조명 참고와 009번 진열 참고의 역할 구분

## 헷갈리는 영역은 사용자가 설명한다

- 줄이려는 문제: 녹지가 도로로, 빈 칸이 책으로 해석되는 문제
- 쓰는 때: 세부 옵션에 이미지 설명을 적었을 때
- 영상에서 확인: [영상 C 7:39–8:11](https://www.youtube.com/watch?v=l2RwDqbTrCo&t=459s) 화면
- 공식 문서에서 확인: 없음
- 범위: 모든 도구
- 앱에서 확인: 책장의 빈 칸과 회색 프레임 설명이 그대로 포함됨

## 고칠 영역과 나머지를 나눠 적는다

- 줄이려는 문제: 작은 수정 요청에 화면 전체가 다시 그려지는 문제
- 쓰는 때: 국소 보정, 구조 보정, 표지 보정
- 영상에서 확인: 없음
- 공식 문서에서 확인: [OpenAI · Image prompting](https://developers.openai.com/api/docs/guides/image-prompting), [OpenAI · Image generation](https://developers.openai.com/api/docs/guides/image-generation), [ChatGPT 도움말 · Images in ChatGPT](https://help.openai.com/en/articles/11084440-images-in-chatgpt), [Firefly · Generative fill](https://helpx.adobe.com/firefly/web/work-with-images/edit-images/generative-fill.html), [Firefly · Markup](https://helpx.adobe.com/firefly/web/work-with-images/edit-images/use-ai-markup.html)
- 범위: 문장은 모든 도구, 영역 지정은 도구 화면에서 설정
- 참고: 세 영상에는 마스크나 부분 편집 시연이 없어 공식 문서만 근거로 삼았다. OpenAI는 마스크도 정확한 경계를 보장하지 않으며 ChatGPT 편집이 선택 영역 밖으로 번질 수 있다고 안내한다.
- 앱에서 확인: 책장 보정과 표지 보정 프리셋

## 배경 교체는 경계와 접지까지 맞춘다

- 줄이려는 문제: 피사체가 오려 붙인 것처럼 뜨는 문제
- 쓰는 때: 배경 교체
- 영상에서 확인: 없음
- 공식 문서에서 확인: [OpenAI · Image prompting](https://developers.openai.com/api/docs/guides/image-prompting)
- 범위: 모든 도구
- 앱에서 확인: “배경만 바꿔줘” 요청

## 제목과 로고는 제공된 원본을 쓴다

- 줄이려는 문제: 표지 제목과 로고가 새로 그려지거나 뭉개지는 문제
- 쓰는 때: 교체용 원본 그래픽이 있거나 글자를 고정할 때
- 영상에서 확인: 없음
- 공식 문서에서 확인: [OpenAI · Image generation](https://developers.openai.com/api/docs/guides/image-generation), [OpenAI · Image prompting](https://developers.openai.com/api/docs/guides/image-prompting), [Firefly · Edit text in images](https://helpx.adobe.com/firefly/web/work-with-images/edit-images/edit-text-in-images.html)
- 범위: 프롬프트로는 보장 불가. 결과에서 철자와 모양을 직접 확인
- 참고: OpenAI는 글자 배치와 선명도에 한계가 있다고 밝히고, 픽셀까지 같아야 하면 원본에 합성하라고 안내한다. Firefly Edit text는 가로로 놓인 라틴 문자만 지원한다.
- 앱에서 확인: 표지 10장 역할 지정, 첨부하지 않은 이미지는 문장에 쓰지 않음

## 실패한 부분만, 조건을 다시 적어 고친다

- 줄이려는 문제: 재편집을 반복하며 처음 조건이 흐려지는 문제
- 쓰는 때: 결과의 문제를 선택했을 때
- 영상에서 확인: [영상 A 17:34–18:27](https://www.youtube.com/watch?v=Qz9K-SylMCc&t=1054s)
- 공식 문서에서 확인: [OpenAI · Image prompting](https://developers.openai.com/api/docs/guides/image-prompting)
- 범위: 모든 도구
- 참고: 영상은 같은 대화창이 앞 내용을 이어받아 어긋나면 새 대화를 권한다. OpenAI는 한 번에 한 가지를 바꾸고 유지 조건을 반복하라고 안내한다.
- 앱에서 확인: 구도, 형태, 글자, 재질 문제별 재편집 프롬프트

## 도구 화면의 설정은 프롬프트 밖에 둔다

- 줄이려는 문제: 해상도나 비율을 글로 적었지만 적용되지 않는 문제
- 쓰는 때: 대상 AI를 골랐을 때
- 영상에서 확인: [영상 B 10:13–10:23](https://www.youtube.com/watch?v=j64mp7UmsCI&t=613s), [영상 B 17:26–17:40](https://www.youtube.com/watch?v=j64mp7UmsCI&t=1046s)
- 공식 문서에서 확인: [ChatGPT 도움말 · Images in ChatGPT](https://help.openai.com/en/articles/11084440-images-in-chatgpt), [Gemini 앱 도움말 · 이미지 생성과 편집](https://support.google.com/gemini/answer/14286560?hl=en), [Firefly · Edit images using text prompts](https://helpx.adobe.com/firefly/web/work-with-images/edit-images/edit-an-image-using-text.html)
- 범위: 도구마다 다름
- 앱에서 확인: 세 도구의 설정 목록, 지원하지 않는 4K 선택 경고
