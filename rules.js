// 조사한 근거와 도구별 사실. 화면, 엔진, docs/rules.md가 모두 이 파일 하나를 읽는다.
(function (root) {
  'use strict';

  const CHECKED = '2026-12-19';

  const VIDEOS = {
    A: { title: '건축/인테리어 AI 렌더 프롬프트 가이드 (뽁숑이)', url: 'https://www.youtube.com/watch?v=Qz9K-SylMCc' },
    B: { title: 'AI 렌더 기초부터 나만의 스킬까지 (뽁숑이)', url: 'https://www.youtube.com/watch?v=j64mp7UmsCI' },
    C: { title: 'AI 렌더링 프롬프트 자동화 도구 (필디)', url: 'https://www.youtube.com/watch?v=l2RwDqbTrCo' },
  };

  const DOCS = {
    oaiPrompt: { title: 'OpenAI · Image prompting', url: 'https://developers.openai.com/api/docs/guides/image-prompting' },
    oaiGen: { title: 'OpenAI · Image generation', url: 'https://developers.openai.com/api/docs/guides/image-generation' },
    oaiModels: { title: 'OpenAI · 모델 목록', url: 'https://developers.openai.com/api/docs/models' },
    oaiSunburst: { title: 'OpenAI · GPT-Image-2.6 Sunburst', url: 'https://developers.openai.com/api/docs/models/gpt-image-2.6-sunburst' },
    oaiFlare: { title: 'OpenAI · GPT-Image-2.6 Flare', url: 'https://developers.openai.com/api/docs/models/gpt-image-2.6-flare' },
    gptImages: { title: 'ChatGPT 도움말 · Images in ChatGPT', url: 'https://help.openai.com/en/articles/11084440-images-in-chatgpt' },
    gptInputs: { title: 'ChatGPT 도움말 · Image Inputs FAQ', url: 'https://help.openai.com/en/articles/8400551-chatgpt-image-inputs-faq' },
    gptFiles: { title: 'ChatGPT 도움말 · File Uploads FAQ', url: 'https://help.openai.com/en/articles/8555545-uploading-images-and-files-in-chatgpt' },
    gemImages: { title: 'Gemini 앱 도움말 · 이미지 생성과 편집', url: 'https://support.google.com/gemini/answer/14286560?hl=en' },
    gemFiles: { title: 'Gemini 앱 도움말 · 파일 첨부', url: 'https://support.google.com/gemini/answer/14903178?hl=en' },
    gemApi: { title: 'Gemini API · Image generation', url: 'https://aistudio.google.com/docs/image-generation' },
    ffEdit: { title: 'Firefly · Edit images using text prompts', url: 'https://helpx.adobe.com/firefly/web/work-with-images/edit-images/edit-an-image-using-text.html' },
    ffFill: { title: 'Firefly · Generative fill', url: 'https://helpx.adobe.com/firefly/web/work-with-images/edit-images/generative-fill.html' },
    ffMarkup: { title: 'Firefly · Markup', url: 'https://helpx.adobe.com/firefly/web/work-with-images/edit-images/use-ai-markup.html' },
    ffRelight: { title: 'Firefly · Relight', url: 'https://helpx.adobe.com/firefly/web/work-with-images/edit-images/adjust-lighting-in-images.html' },
    ffText: { title: 'Firefly · Edit text in images', url: 'https://helpx.adobe.com/firefly/web/work-with-images/edit-images/edit-text-in-images.html' },
    ffUpscale: { title: 'Firefly · Upscale', url: 'https://helpx.adobe.com/firefly/web/work-with-images/edit-images/upscale-images.html' },
    d5Lite: { title: 'D5 · D5 Lite 시스템 요구 사항', url: 'https://docs.d5render.com/lite/system-requirements' },
    ffPrompt: { title: 'Firefly · Writing effective text prompts', url: 'https://helpx.adobe.com/firefly/web/work-with-images/generate-images/writing-effective-text-prompts.html' },
  };

  // video: [영상 키, 시작 초, 끝 초]. 화면으로 직접 확인한 장면은 seen: true, 자막으로만 확인했으면 생략.
  const RULES = {
    number: {
      title: '이미지는 번호와 역할로 부른다',
      solves: '참고 이미지의 배경이나 물체가 결과에 섞이는 문제',
      when: '이미지가 한 장 이상일 때 항상',
      video: [['B', 298, 304], ['B', 398, 414]],
      docs: ['oaiPrompt', 'gptInputs'],
      note: 'ChatGPT는 원본 파일명을 처리하지 않는다고 안내하므로 파일명은 프롬프트 밖의 첨부 목록에만 적는다.',
      scope: '모든 도구',
      test: '서점 12장에서 순서와 역할을 바꿔 번호 갱신 확인',
    },
    lock: {
      title: '고정할 구조를 항목별로 적는다',
      solves: '카메라, 가구 수, 개구부가 바뀌는 문제',
      when: '기본값. 요청에서 바꾸라고 한 항목은 고정 목록에서 뺀다',
      video: [['A', 430, 524], ['B', 524, 540, true]],
      docs: ['oaiPrompt'],
      note: '영상의 (Zero deformation:1.4) 같은 가중치 표기는 ControlNet 계열 문법이라고 영상에서도 설명한다. 세 대상 도구의 문서에는 없어서 쓰지 않는다.',
      scope: '문장은 모든 도구, 가중치와 depth/edge 제어는 해당 기능이 있는 도구만',
      test: '5개 대상에서 고정 문구 출력, 시점 변경 요청에서 구도 고정 해제',
    },
    exist: {
      title: '원본에 없는 요소를 만들지 않게 한다',
      solves: '프롬프트에 적힌 창이나 도로가 원본에 없는데 새로 생기는 문제',
      when: '항상. 요청에 창, 문, 도로, 조명 기구가 나오면 화면에서도 확인을 요청',
      video: [['A', 885, 999, true], ['C', 330, 347, true]],
      docs: ['oaiPrompt'],
      note: '영상 A는 정면에 창이 없는 방에 “정면 창에는 바다 배경”을 요청하자 창이 새로 생긴 결과를 보여준다.',
      scope: '모든 도구',
      test: '“정면 창에 바다 배경” 요청에서 경고와 방지 문구 확인',
    },
    once: {
      title: '중요한 조건을 앞에, 한 번만 적는다',
      solves: '같은 재질이나 구도를 여러 번 다르게 적어 모델이 혼동하는 문제',
      when: '항상',
      video: [['A', 811, 835, true], ['A', 1115, 1142]],
      docs: [],
      note: '영상 제작자의 실무 의견이다. 같은 줄이 두 번 나오지 않는지는 자동 테스트로 확인한다.',
      scope: '모든 도구',
      test: '모든 케이스에서 중복 줄 0개',
    },
    light: {
      title: '빛은 방향, 확산, 그림자로 적는다',
      solves: '밝기만 올라가고 평면적으로 보이는 문제',
      when: '전체 실사화, 조명 변경',
      video: [['A', 596, 614], ['C', 115, 123]],
      docs: ['oaiPrompt'],
      scope: '모든 도구. Firefly는 Relight 패널로도 조정 가능',
      test: '흐린 날 외관, 기존 사진 조명 변경',
    },
    surface: {
      title: '재질을 교체하지 않고 표면 반응을 바꾼다',
      solves: '바닥재 크기나 무늬 배율이 어긋나고 플라스틱처럼 보이는 문제',
      when: '전체 실사화, 재질 변경',
      video: [['A', 524, 586], ['A', 766, 800]],
      docs: ['oaiPrompt'],
      scope: '모든 도구',
      test: '가구의 목재와 패브릭만 실사화',
    },
    camera: {
      title: '카메라는 원본 이미지가 정한다',
      solves: '초점거리 지시가 원본 구도와 충돌하는 문제',
      when: '구도가 고정되어 있을 때',
      video: [['A', 639, 668]],
      docs: ['oaiPrompt'],
      note: 'OpenAI는 카메라 수치를 외관에 대한 단서로 설명하며 물리적 재현을 보장하지 않는다.',
      scope: '모든 도구',
      test: '구도 고정 상태의 모든 출력에 mm, f/ 값이 없음',
    },
    placeholder: {
      title: '모델링 구분색을 마감으로 읽지 않게 한다',
      solves: '레이어 색이 실제 금색이나 파란색 마감으로 렌더되는 문제',
      when: '세부 옵션에서 “원본 색은 임시 구분색”을 켰을 때',
      video: [['C', 140, 163, true]],
      docs: [],
      scope: '모든 도구',
      test: '옵션을 켜면 색상 고정이 빠지고 구분색 문구가 들어감',
    },
    reference: {
      title: '참고 이미지에서 가져올 것만 적는다',
      solves: '참고 사진의 배치나 물체까지 따라오는 문제',
      when: '조명·스타일, 재질, 구도, 진열 참고가 있을 때',
      video: [['B', 283, 340], ['C', 163, 181]],
      docs: ['oaiPrompt'],
      note: '영상 C의 첫 시도(4:18~4:35)는 참고 이미지의 푸른 분위기가 일부 빠졌다. 참고 이미지는 결과를 보장하지 않는다.',
      scope: '문장은 모든 도구. Firefly의 참고 이미지 지원은 선택한 모델에 따라 다름',
      test: '서점 조명 참고와 009번 진열 참고의 역할 구분',
    },
    facts: {
      title: '헷갈리는 영역은 사용자가 설명한다',
      solves: '녹지가 도로로, 빈 칸이 책으로 해석되는 문제',
      when: '세부 옵션에 이미지 설명을 적었을 때',
      video: [['C', 459, 491, true]],
      docs: [],
      scope: '모든 도구',
      test: '책장의 빈 칸과 회색 프레임 설명이 그대로 포함됨',
    },
    local: {
      title: '고칠 영역과 나머지를 나눠 적는다',
      solves: '작은 수정 요청에 화면 전체가 다시 그려지는 문제',
      when: '국소 보정, 구조 보정, 표지 보정',
      video: [],
      docs: ['oaiPrompt', 'oaiGen', 'gptImages', 'ffFill', 'ffMarkup'],
      note: '세 영상에는 마스크나 부분 편집 시연이 없어 공식 문서만 근거로 삼았다. OpenAI는 마스크도 정확한 경계를 보장하지 않으며 ChatGPT 편집이 선택 영역 밖으로 번질 수 있다고 안내한다.',
      scope: '문장은 모든 도구, 영역 지정은 도구 화면에서 설정',
      test: '책장 보정과 표지 보정 프리셋',
    },
    background: {
      title: '배경 교체는 경계와 접지까지 맞춘다',
      solves: '피사체가 오려 붙인 것처럼 뜨는 문제',
      when: '배경 교체',
      video: [],
      docs: ['oaiPrompt'],
      scope: '모든 도구',
      test: '“배경만 바꿔줘” 요청',
    },
    artwork: {
      title: '제목과 로고는 제공된 원본을 쓴다',
      solves: '표지 제목과 로고가 새로 그려지거나 뭉개지는 문제',
      when: '교체용 원본 그래픽이 있거나 글자를 고정할 때',
      video: [],
      docs: ['oaiGen', 'oaiPrompt', 'ffText'],
      note: 'OpenAI는 글자 배치와 선명도에 한계가 있다고 밝히고, 픽셀까지 같아야 하면 원본에 합성하라고 안내한다. Firefly Edit text는 가로로 놓인 라틴 문자만 지원한다.',
      scope: '프롬프트로는 보장 불가. 결과에서 철자와 모양을 직접 확인',
      test: '표지 10장 역할 지정, 첨부하지 않은 이미지는 문장에 쓰지 않음',
    },
    retry: {
      title: '실패한 부분만, 조건을 다시 적어 고친다',
      solves: '재편집을 반복하며 처음 조건이 흐려지는 문제',
      when: '결과의 문제를 선택했을 때',
      video: [['A', 1054, 1107]],
      docs: ['oaiPrompt'],
      note: '영상은 같은 대화창이 앞 내용을 이어받아 어긋나면 새 대화를 권한다. OpenAI는 한 번에 한 가지를 바꾸고 유지 조건을 반복하라고 안내한다.',
      scope: '모든 도구',
      test: '구도, 형태, 글자, 재질 문제별 재편집 프롬프트',
    },
    settings: {
      title: '도구 화면의 설정은 프롬프트 밖에 둔다',
      solves: '해상도나 비율을 글로 적었지만 적용되지 않는 문제',
      when: '대상 AI를 골랐을 때',
      video: [['B', 613, 623], ['B', 1046, 1060]],
      docs: ['gptImages', 'gemImages', 'ffEdit'],
      scope: '도구마다 다름',
      test: '세 도구의 설정 목록, 지원하지 않는 4K 선택 경고',
    },
  };

  // 공식 문서에서 확인한 값만 적는다. null은 "문서에서 찾지 못함".
  const TOOLS = {
    generic: {
      ko: '범용', maxImages: null, maxMB: null, docs: [], resolutions: null,
      limitNote: '도구마다 첨부 한도가 다릅니다. 알고 있다면 직접 입력하세요.',
      settings: { always: ['출력 비율은 원본과 같게 설정합니다.'], local: ['영역 선택이나 마스크 기능이 있으면 수정할 부분만 선택합니다.'] },
    },
    chatgpt: {
      ko: 'ChatGPT', maxImages: null, maxMB: 20, docs: ['gptImages', 'gptInputs', 'gptFiles'], resolutions: [],
      limitNote: '메시지당 이미지 수는 공식 도움말에 없습니다. 업로드는 3시간에 80개, 무료 계정은 하루 3개로 안내합니다.',
      resolutionNote: 'ChatGPT 웹의 출력 해상도 선택은 공식 도움말에서 확인되지 않습니다.',
      settings: {
        always: ['비율을 바꿔야 하면 이미지를 열고 Resize에서 고릅니다.', '긴 프롬프트가 파일로 첨부되면 “텍스트 필드에 표시”를 누릅니다.'],
        local: ['고칠 위치는 Comment로 표시합니다. 선택한 영역 밖도 바뀔 수 있습니다.'],
      },
    },
    gemini: {
      ko: 'Gemini', maxImages: 10, maxMB: 100, docs: ['gemImages', 'gemFiles'], resolutions: ['1K', '2K'],
      limitNote: 'Gemini 앱은 프롬프트당 파일 10개까지 안내합니다.',
      resolutionNote: 'Gemini 앱의 다운로드 크기는 무료 1K, AI Plus 이상 2K입니다. 4K는 API 문서에만 있습니다.',
      settings: {
        always: ['비율을 바꿔야 하면 이미지 편집기의 Resize에서 고릅니다.'],
        local: ['이미지를 클릭해 편집기를 열고 Select로 고칠 물체나 위치를 지정합니다.'],
      },
    },
    firefly: {
      ko: 'Firefly', maxImages: null, maxMB: null, docs: ['ffEdit', 'ffFill', 'ffMarkup', 'ffRelight', 'ffUpscale'], resolutions: ['1K', '2K', '4K'],
      limitNote: '참고 이미지 수와 지원 여부는 선택한 모델에 따라 다르며 도움말에 장수가 없습니다.',
      resolutionNote: '4K는 Gemini 3.1 (Nano Banana 2) 모델에서만 안내합니다. Firefly와 Gemini 3는 1K, 2K입니다.',
      settings: {
        always: ['Image > Edit image에서 이미지를 올리고 모델을 먼저 고릅니다.', 'Aspect ratio와 Resolution은 패널에서 설정합니다.'],
        local: ['Fill의 브러시나 Markup의 Region으로 고칠 부분만 지정합니다.'],
        relight: ['Relight 도구를 쓰면 광원을 최대 3개까지 직접 배치할 수 있습니다.'],
      },
    },
  };

  // 모델 추천. 이름이나 기능이 바뀌면 여기와 CHECKED만 고친다.
  const MODELS = {
    chatgpt: {
      name: 'ChatGPT Images 2.6',
      where: '새 채팅에 이미지를 순서대로 첨부하고 프롬프트를 보냅니다. 사이드바의 Images에서 시작해도 됩니다. 안 보이면 Explore 아래에 있습니다.',
      region: '결과를 연 뒤 Comment로 고칠 위치를 찍습니다. 선택한 곳 밖도 바뀔 수 있습니다.',
      plan: '모든 요금제에서 이미지 생성을 쓸 수 있고, Images with thinking은 Plus, Pro, Business에서 제공합니다.',
      docs: ['gptImages'],
    },
    api: [
      { id: 'gpt-image-2.6-sunburst', first: '편집 정밀도 우선', why: '정교한 시각 작업과 이미지 편집용으로 안내하는 모델입니다.', docs: ['oaiSunburst', 'oaiGen'] },
      { id: 'gpt-image-2.6-flare', first: '속도 우선', why: '빠르게 반복하는 생성과 편집용으로 안내하는 모델입니다.', docs: ['oaiFlare', 'oaiGen'] },
    ],
    render: {
      name: 'D5 Render, D5 Lite', docs: ['d5Lite'],
      why: '이미지 생성은 비슷하게 다시 그리는 방식이라 선반 수, 책 표지, 이음매가 달라질 수 있습니다. 스케치업 원본이 있다면 렌더러로 먼저 뽑고, 그 렌더를 원본으로 넣어 빛과 질감만 다듬는 편이 정확합니다.',
      needs: ['D5 Lite, Windows: Windows 10 20H2 이상, NVIDIA RTX 20 시리즈 이상, SketchUp 2021.1~2027. 2027은 D5 Lite 1.8.0 이상.', 'D5 Lite, Mac: Apple M3 이상, macOS 26 이상, SketchUp 2021.1~2026. 2027 파일은 2026 이하로 다시 저장해야 합니다.', 'D5 Render: Windows. Mac 지원은 공식 문서에서 확인하지 못했습니다.'],
    },
    alternatives: {
      fill: { name: 'Adobe Firefly의 Generative fill', why: '브러시로 칠한 영역을 지정해 편집할 수 있습니다. ChatGPT는 선택한 곳 밖도 바뀔 수 있다고 안내합니다.', docs: ['ffFill'] },
      relight: { name: 'Adobe Firefly의 Relight', why: '광원을 최대 3개까지 직접 놓아 빛 방향을 지정할 수 있습니다.', docs: ['ffRelight'] },
    },
  };

  const api = { CHECKED, VIDEOS, DOCS, RULES, TOOLS, MODELS };
  root.PhotoRules = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
