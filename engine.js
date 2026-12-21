// 요청 한 줄 + 이미지 목록(과 vision이 본 값) → 영문 프롬프트. DOM을 쓰지 않는다.
(function (root) {
  'use strict';
  const { RULES, TOOLS, MODELS } = root.PhotoRules || require('./rules.js');
  const LIB = root.PhotoLibrary || require('./library.js');

  const ROLES = {
    source: { ko: '모델링 캡처', hint: '구도와 형상의 기준' },
    target: { ko: '편집 대상', hint: '고칠 기존 결과물' },
    style: { ko: '조명·스타일 참고', hint: '빛과 질감만' },
    artwork: { ko: '교체용 원본 그래픽', hint: '표지, 로고, 라벨' },
    material: { ko: '재질 샘플', hint: '지정한 부위의 마감' },
    composition: { ko: '구도 참고', hint: '카메라와 화면 구성만' },
    display: { ko: '진열 참고', hint: '겹침, 기울기, 두께만' },
  };

  const SCOPES = {
    realize: { ko: '전체 실사화', frees: ['lighting', 'material'] },
    relight: { ko: '조명만 변경', frees: ['lighting'] },
    material: { ko: '재질만 변경', frees: ['material'] },
    background: { ko: '배경 교체', frees: ['background'] },
    local: { ko: '국소 보정', frees: [] },
    artwork: { ko: '원본 그래픽 삽입', frees: ['text'] },
  };

  const PRESETS = {
    auto: { ko: '요청에 맞춰 자동', scope: null },
    lock: { ko: '구도 고정 실사화', scope: 'realize' },
    hero: { ko: '캠페인 히어로', scope: 'realize' },
    shelf: { ko: '책장 구조 보정', scope: 'local', needs: ['target', 'source'] },
    cover: { ko: '책자 표지 보정', scope: 'artwork', needs: ['target', 'artwork'] },
  };

  const SUBJECTS = {
    general: { ko: '지정 안 함', match: null },
    books: { ko: '서점·도서 진열', match: /서점|도서관|책장|서가|책자|책 ?표지|book|library/i },
    interior: { ko: '인테리어', match: /인테리어|실내|거실|주방|침실|사무실|카페|매장|interior|living ?room/i },
    exterior: { ko: '건축 외관', match: /외관|건물|건축|파사드|주택|빌딩|조감|façade|facade|exterior|building/i },
    furniture: { ko: '가구', match: /가구|의자|소파|테이블|책상|침대|수납장|다리 구조|furniture|chair|sofa|couch|stool|table|desk|\bbed\b|cabinet/i },
    package: { ko: '제품 패키지', match: /패키지|포장|박스|상자|라벨|용기|package|packaging|label|\bbox\b|carton/i },
    product: { ko: '제품', match: /제품|상품|기기|병|화장품|신발|시계|product|bottle/i },
  };

  const KINDS = {
    unknown: { ko: '모름' },
    viewport: { ko: '3D 뷰포트·렌더', match: /스케치업|sketchup|skp|뷰포트|viewport|3d|모델링|렌더|rhino|revit|blender/i },
    drawing: { ko: '스케치·일러스트', match: /스케치(?!업)|손그림|도면|일러스트|드로잉|illustration|sketch(?!up)|drawing/i },
    photo: { ko: '사진', match: /기존 사진|이 사진|사진의|사진에서|찍은 사진|사진 ?조명|this photo|existing photo/i },
  };

  const ELEMENTS = {
    camera: { ko: '구도·카메라', match: /구도|카메라|시점|앵글|원근|화각|프레임|camera|composition|framing|perspective|angle|viewpoint/i },
    geometry: { ko: '형태·구조', match: /형태|구조|모양|비율|실루엣|매스|개구부|파사드|윤곽|shape|geometry|structure|silhouette|proportion|form\b/i },
    layout: { ko: '배치·위치', match: /배치|위치|간격|빈 ?칸|layout|position|placement|arrangement/i },
    objects: { ko: '물체 종류·개수', match: /물체|개수|수량|소품|사람|가구|의자|책(?!상|장|자|등)|objects?\b|props/i },
    color: { ko: '색상', match: /색상|색깔|컬러|색(?=[은을이만도과\s]|$)|colou?rs?\b/i },
    material: { ko: '재질·마감', match: /재질|소재|질감|마감|material|texture|finish/i },
    lighting: { ko: '조명·시간대', match: /조명|빛|자연광|시간대|그림자|light|shadow/i },
    background: { ko: '배경', match: /배경|background|backdrop/i },
    text: { ko: '글자·로고·인쇄', match: /로고|글자|텍스트|제목|타이포|라벨|표지|인쇄|그래픽|레이아웃|logo|text|typograph|label|title|lettering|artwork/i },
  };

  const GEOMETRY = {
    general: 'silhouettes, proportions, part counts, edges and openings',
    books: 'walls, columns, openings, shelf counts, partitions, shelf heights and display frames',
    interior: 'walls, columns, window and door openings, furniture silhouettes and thicknesses',
    exterior: 'massing, roofline, façade openings, mullion spacing, panel joints and setbacks',
    furniture: 'silhouette, proportions, leg count and leg shape, thicknesses, joints and seams',
    package: 'package silhouette, proportions, panel edges, folds and closures',
    product: 'silhouette, proportions, part lines, controls, openings and edge radii',
  };

  // 대상마다 필요한 선명도. "고화질" 대신 무엇이 읽혀야 하는지 적는다.
  const DETAIL = {
    general: ['Surfaces: show texture at its real-world scale, with roughness and reflections that differ between materials.'],
    books: [
      'Shelving: painted panels carry soft, broad reflections and thin edge highlights; compartments darken naturally toward the back.',
    ],
    interior: ['Surfaces: wood grain follows each board at real scale, painted panels carry broad soft reflections, textiles show weave only where the camera is close, and glass both transmits and reflects.'],
    exterior: ['Façade: cladding joints stay straight and evenly spaced, glass shows sky reflection together with interior depth, and the building meets the ground with a believable contact line.'],
    furniture: [
      'Wood: grain runs along the length of each part and changes direction at the joints.',
      'Upholstery: the weave is fine and at real scale, with slight compression along existing seams.',
    ],
    package: ['Package: edges stay crisp, board or film has visible thickness, and reflections pass over the print without hiding it.'],
    product: ['Product: the silhouette stays crisp against the background, and each material has its own highlight shape and softness.'],
  };

  const MATERIALS = {
    oak: [/오크|참나무|\boak\b/i, 'oak', '오크'],
    walnut: [/월넛|호두나무|walnut/i, 'walnut', '월넛'],
    wood: [/목재|원목|우드|나무 ?(?:결|재질|무늬|상판)|\bwood(?:en)?\b|timber/i, 'wood', '목재'],
    fabric: [/패브릭|직물|린넨|천 재질|fabric|linen|upholstery/i, 'fabric', '패브릭'],
    metal: [/금속|메탈|스틸|철제|알루미늄|metal|steel/i, 'metal', '금속'],
    glass: [/유리|\bglass\b/i, 'glass', '유리'],
    concrete: [/콘크리트|concrete/i, 'concrete', '콘크리트'],
    stone: [/대리석|석재|marble|stone/i, 'stone', '석재'],
    leather: [/가죽|leather/i, 'leather', '가죽'],
    paper: [/종이|paper/i, 'paper', '종이'],
    brick: [/벽돌|brick/i, 'brick', '벽돌'],
  };

  // [id, 바뀌는 요소, 인식 패턴, 영어 지시, 화면 표시, 시간대 여부]
  const DIRECTIVES = [
    ['morning', 'lighting', /오전|아침|morning/i, 'soft late-morning daylight with one clear direction and gentle falloff', '오전 자연광', true],
    ['noon', 'lighting', /한낮|정오|대낮|\bnoon\b/i, 'bright midday daylight with short, defined shadows', '한낮', true],
    ['overcast', 'lighting', /흐린|흐림|구름 ?낀|overcast|cloudy/i, 'even overcast daylight with broad soft shadows, low contrast and no visible sun', '흐린 날', true],
    ['sunset', 'lighting', /노을|석양|해 ?질|일몰|sunset|golden hour/i, 'low warm sunset light with long soft shadows', '석양', true],
    ['evening', 'lighting', /저녁|dusk|evening|블루 ?아워|blue hour/i, 'dusk light with a cool ambient tone, balanced by the light fixtures already present', '저녁', true],
    ['night', 'lighting', /야경|밤(?=[에의으 ]|$|풍경|분위기)|\bnight\b/i, 'night light coming only from the fixtures and openings already present', '밤', true],
    ['side', 'lighting', /측광|직사광|옆에서 ?(?:들어|비추)|side ?light|direct sun/i, 'direct sunlight from one side with defined shadows', '직접 측광', true],
    ['day', 'lighting', /낮(?=[에의으 ]|$|시간)|daytime/i, 'neutral daytime light', '낮', true],
    ['studio', 'lighting', /스튜디오|studio/i, 'controlled studio light from a large soft source, with a clean shadow under the subject', '스튜디오 조명', true],
    ['daylight', 'lighting', /자연광|daylight|natural light/i, 'natural daylight with one clear direction and gentle falloff', '자연광', true],
    ['backlit', 'lighting', /역광|backlit|backlight/i, 'light from behind the subject with a controlled rim and readable shadow detail', '역광'],
    ['warm', 'lighting', /따뜻|따듯|\bwarm/i, 'a slightly warm white balance with whites still reading as white', '따뜻한 톤'],
    ['cool', 'lighting', /차가운|차갑|\bcool\b/i, 'a slightly cool white balance with neutral greys', '차가운 톤'],
    ['bright', 'lighting', /밝게|밝은|환하게|brighter/i, 'a brighter exposure that still holds highlight detail', '밝게'],
    ['dark', 'lighting', /어둡게|어두운|darker/i, 'a darker exposure that still holds shadow detail', '어둡게'],
    ['snow', 'background', /눈 ?(?:이 ?)?(?:내리|내린|오는|온|쌓|덮)|설경|\bsnow/i, 'snow resting only on outdoor upward-facing surfaces', '눈'],
    ['rain', 'background', /비 ?(?:가 ?)?(?:내리|내린|오는|온)|\brain/i, 'rain-wet outdoor ground with restrained reflections', '비'],
    ['fog', 'background', /안개|\bfog|\bmist/i, 'light fog that thickens with distance and leaves the main subject clear', '안개'],
    ['white-bg', 'background', /(?:흰|하얀|화이트|백색) ?(?:색 ?)?배경|배경[을은]? ?(?:흰|하얀|화이트)|white background/i, 'a plain white background and a soft contact shadow', '흰 배경'],
    ['clear-bg', 'background', /투명 ?배경|배경[을은]? ?투명|누끼|transparent background/i, 'a fully transparent background', '투명 배경'],
    ['forest', 'background', /숲|forest/i, 'a forest', '숲'],
    ['sea', 'background', /바다|해변|\bsea\b|ocean|beach/i, 'the sea', '바다'],
    ['city', 'background', /도시|도심|\bcity\b/i, 'a city', '도시'],
    ['ad', null, /광고|캠페인|commercial|advertis/i, 'Finish: a commercial advertising photograph, reached through light, exposure and clean tonal separation only.', '광고 사진'],
    ['editorial', null, /잡지|매거진|에디토리얼|editorial|magazine/i, 'Finish: a restrained editorial photograph with natural contrast.', '에디토리얼'],
    ['catalog', null, /카탈로그|catalog/i, 'Finish: a neutral catalogue photograph with accurate colour and even exposure.', '카탈로그'],
  ];

  // 영어로 옮길 수 없는 구체적 변경. 요소의 고정만 풀고 요청 원문을 함께 보낸다.
  const CHANGE = '[^,.]*(?:바꿔|바꾸|바꿀|변경|교체|새로|옮겨|돌려|낮춰|높여|change|move)';
  const OPEN_CHANGES = [
    ['camera', new RegExp(`(?:구도|시점|앵글|카메라|화각|프레임|각도)${CHANGE}|새(?:로운)? ?(?:구도|앵글|시점|각도)|다른 ?(?:각도|구도|앵글|시점)|대표 ?컷|클로즈업|위에서 ?(?:본|내려)|조감도로|정면에서 ?본|눈높이로|더 ?넓게|광각|줌 ?인|줌 ?아웃|(?:change|move)[^,.]*(?:camera|angle|viewpoint)|close-?up|bird.s.eye|zoom`, 'i')],
    ['geometry', new RegExp(`(?:형태|모양|디자인|구조|비율)${CHANGE}|change[^,.]*(?:shape|design|structure)`, 'i')],
    ['layout', new RegExp(`(?:배치|위치)${CHANGE}|재배치|rearrange`, 'i')],
    ['color', new RegExp(`(?:색상|색깔|색(?! ?배경)|컬러)[을를은]?${CHANGE}|(?:change|recolou?r)[^,.]*colou?r`, 'i')],
    ['objects', /(?:추가|배치해|놓아|놓고|심어|앉혀|세워|제거|지워|지우|없애|넣어)|\b(?:add|remove|delete|erase)\b/i],
  ];

  // 새 구도. [인식 패턴, 영어, 한국어]
  const VIEWS = [
    [/입구에서 ?(?:본|보는|바라본|찍)/, 'a diagonal view from the entrance', '입구에서 본 사선 전경'],
    [/조감도?|버드 ?아이|위에서 ?(?:본|내려다|보는|찍)|탑 ?뷰|부감|bird.s.eye|top view/i, "an elevated bird's-eye view", '위에서 내려다본 각도'],
    [/사선|대각선|3\/4|45도|three-quarter/i, 'a three-quarter view', '3/4 사선 각도'],
    [/정면(?:에서 ?(?:본|보는|찍)| ?(?:구도|뷰|앵글|각도|시점|컷))|front view/i, 'a straight-on frontal view', '정면'],
    [/(?:측면|옆)(?:에서 ?(?:본|보는|찍)| ?(?:구도|뷰|앵글|각도|시점|컷))|side view/i, 'a side view', '측면'],
    [/클로즈 ?업|가까이서|close-?up/i, 'a close-up view', '클로즈업'],
    [/로우 ?앵글|아래에서 ?(?:본|올려|찍)|low angle/i, 'a low-angle view', '낮은 각도'],
    [/눈높이|아이 ?레벨|eye.level/i, 'an eye-level view', '눈높이'],
    [/더 ?넓게|광각|줌 ?아웃|wider/i, 'a wider view', '더 넓은 화면'],
  ];
  // 구도를 새로 잡고 싶지만 각도를 정하지 않았을 때의 후보 두 개
  const ROOM = [{ en: "a diagonal view from the entrance that shows the room's depth", ko: '입구에서 본 사선 전경', why: '공간의 깊이가 드러납니다' }, { en: 'a straight-on eye-level view of the main wall', ko: '주요 벽의 눈높이 정면', why: '배치와 좌우 균형이 읽힙니다' }];
  const OBJECT = [{ en: 'a three-quarter view showing the front and one side', ko: '정면과 측면이 보이는 3/4 각도', why: '형태와 두께가 함께 보입니다' }, { en: 'a straight-on frontal view with minimal distortion', ko: '왜곡이 적은 정면', why: '비율과 앞면이 정확히 읽힙니다' }];
  const VIEW_OPTIONS = {
    general: OBJECT, furniture: OBJECT, product: OBJECT, package: [OBJECT[1], OBJECT[0]], books: ROOM, interior: ROOM,
    exterior: [{ en: 'a street-corner view showing two façades', ko: '두 입면이 보이는 모서리 시점', why: '매스와 깊이가 드러납니다' }, { en: 'a straight-on view of the main façade', ko: '주 입면 정면', why: '개구부와 입면 비례가 읽힙니다' }],
  };

  // 짧은 영어로 옮길 수 있는 낱말. 여기에 없으면 원문을 따옴표로 보낸다.
  const NOUNS = [
    [/소파/, 'sofa'], [/의자/, 'chair'], [/열람 ?(?:석|좌석|테이블|책상)/, 'reading tables'], [/(?<!열람 ?)테이블|탁자/, 'table'], [/(?<!열람 ?)책상/, 'desk'], [/침대/, 'bed'], [/수납장|캐비닛/, 'cabinet'],
    [/빈 ?칸/, 'empty shelf compartments'], [/책장|서가|책꽂이/, 'bookshelves'], [/선반/, 'shelves'], [/카운터|계산대/, 'counter'], [/진열대|매대/, 'display units'], [/책자|책 ?표지|표지/, 'book covers'], [/책(?=[을은이들\s과]|$)/, 'books'], [/가구/, 'furniture'],
    [/펜던트|램프|조명 ?기구/, 'light fixtures'], [/커튼/, 'curtains'], [/러그|카펫/, 'rug'], [/벽(?!돌)/, 'walls'], [/바닥/, 'floor'], [/천장/, 'ceiling'],
    [/창문|창호|창(?=[은을이의에\s]|$)/, 'windows'], [/(?<![가-힣])문(?=[은을이의\s]|$)/, 'door'], [/지붕/, 'roof'], [/계단/, 'stairs'], [/기둥/, 'columns'], [/난간/, 'railing'],
    [/간판/, 'sign'], [/자동차|차량/, 'cars'], [/사람|인물|행인/, 'people'], [/나무(?! ?(?:결|재질|무늬|상판|다리))|가로수/, 'trees'], [/식물|화분/, 'plants'], [/하늘/, 'sky'],
    [/전선|전봇대/, 'power lines'], [/워터마크/, 'watermark'], [/소품/, 'props'], [/다리/, 'leg structure'], [/쿠션/, 'cushions'], [/손잡이/, 'handles'], [/뚜껑/, 'cap'],
    [/라벨/, 'label'], [/로고/, 'logo'], [/글자|글씨|텍스트|제목|타이포(?:그래피)?/, 'lettering'], [/개구부/, 'façade openings'], [/매스/, 'massing'], [/파사드/, 'façade'], [/패키지|포장|상자|박스/, 'package'],
  ];
  const PLACES = [[/정면(?= ?(?:창|벽|문))/, 'at the front'], [/왼쪽|좌측/, 'on the left'], [/오른쪽|우측/, 'on the right'], [/가운데|중앙/, 'in the center'], [/앞쪽|전면|앞(?=[의에]|\s)/, 'in the foreground'], [/뒤쪽|안쪽|뒤(?=[의에]|\s)/, 'in the background'], [/위쪽|상단/, 'at the top'], [/아래쪽|하단/, 'at the bottom']];
  const COLORS = [[/흰색|하얀색|화이트|하얗게/, 'white'], [/검은색|검정색?|블랙|까맣게/, 'black'], [/회색|그레이/, 'gray'], [/베이지색?/, 'beige'], [/갈색|브라운/, 'brown'], [/빨간색?|레드/, 'red'], [/파란색?|블루(?! ?아워)/, 'blue'], [/남색|네이비/, 'navy'], [/초록색?|녹색|그린/, 'green'], [/노란색?|옐로/, 'yellow'], [/주황색?|오렌지색?/, 'orange'], [/분홍색?|핑크색?/, 'pink'], [/보라색?|퍼플/, 'purple']];

  // 요청 문장에 적힌 결과의 문제. 전체를 다시 실사화하지 않고 그 부분만 고친다.
  const PROBLEMS = [
    ['text', /(?:글자|글씨|제목|로고|표지|인쇄물?|라벨|텍스트)[^,.]*(?:뭉개|깨|흐릿|이상|일그러|번[지졌])/],
    ['camera', /(?:구도|원근|시점|프레임|수평|수직|앵글)[^,.]*(?:틀어|기울|어긋|왜곡|비뚤)/],
    ['plastic', /플라스틱 ?(?:처럼|같)|장난감 ?(?:처럼|같)/],
    ['bright', /(?:조명|빛|노출|하이라이트)[^,.]*(?:과하|과다|과해|너무|날아|세[다요]?$)|너무 ?밝|과노출/],
    ['light', /(?:조명|빛|그림자)[^,.]*(?:어색|이상|안 ?맞)/],
    ['shape', /(?:형태|모양|구조)[^,.]*(?:달라|이상|무너|변했|바뀌었|바뀜)/],
    ['added', /없던[^,.]*(?:생|추가)/], ['missing', /(?:빠졌|사라졌|합쳐졌|없어졌)/],
    ['fake', /HDR|과보정|CG ?(?:처럼|같|느낌)/i],
  ];

  const REAL = /실사|사진 ?(?:처럼|같)|포토리얼|진짜처럼|실제처럼|photo-?real|realistic|real photo|like a photo/i;
  const LOCK = /고정|유지|그대로|보존|지켜|(?:바꾸|변경하|건드리|움직이|손대)지 ?(?:말|마|않)|\b(?:keep|preserve|lock|maintain|retain)\b|(?:don.t|do not|without) (?:chang|mov|alter)/i;
  const FORBID = /지 ?(?:말|마|않)|없이|빼고|금지|\bwithout\b|\bno\b|don.t|do not/i;
  // 화면에 천장이나 공간이 더 나오게 해 달라는 말. 문장으로는 지킬 수 없어 시점 선택에서 풀게 한다.
  const REFRAME = /(?:천장|천정|위쪽|공간감|깊이감|높이감)[^,.]*(?:더|보이|보여|나오|드러|담|들어오|강조|살려|넓)|올려다|프레임[^,.]*(?:넓|확장)|(?:show|reveal|include|more)[^,.]*ceiling|look(?:ing)? up|zoom(?:ed)? out|widen|(?:expand|extend)[^,.]*(?:frame|canvas)/i;
  const ART = '(?:표지|로고|라벨|아트워크|그래픽|인쇄면|포스터|간판|cover|logo|label|artwork)';
  const FRAGILE = /창(?:문|호)?(?=[에은을이의\s])|문(?=[에은을이의]\s)|(?<!각|구|정|속|온|농|강)도로|조명 ?기구|거울|계단|window|\bdoor|\broad|mirror|stairs/i;

  // 요청의 빛 표현과 같은 뜻의 프리셋. 같은 말을 글로 쓰든 눌러서 고르든 같은 지시가 나온다.
  const DIR_LIB = { morning: 'morning', overcast: 'overcast', side: 'side', sunset: 'golden', evening: 'blue', night: 'night', studio: 'studio', backlit: 'backlit' };
  const sayOf = (p, o, key = 'say') => (typeof p[key] === 'function' ? p[key](o) : p[key] ? [p[key]] : []);
  const lineOf = (p, o) => (typeof p.line === 'function' ? p.line(o) : p.line || '');
  const checkOf = (p, o) => (typeof p.check === 'function' ? p.check(o) : p.check || '');

  // 사용자가 알려준 공간 이름. 앞에 있을수록 먼저 맞춘다.
  const VENUES = [
    [/북 ?카페/, 'book café'], [/서점|책방/, 'bookstore'], [/도서관/, 'library'], [/카페|커피/, 'café'], [/식당|레스토랑|음식점/, 'restaurant'], [/미술관/, 'art museum'], [/박물관/, 'museum'], [/갤러리|화랑/, 'gallery'],
    [/전시/, 'exhibition space'], [/쇼룸/, 'showroom'], [/팝업/, 'pop-up store'], [/회의실/, 'meeting room'], [/사무실|오피스/, 'office'], [/교실|강의실/, 'classroom'], [/로비/, 'lobby'], [/객실/, 'hotel room'], [/병원|의원/, 'clinic'],
    [/거실/, 'living room'], [/주방|부엌/, 'kitchen'], [/침실/, 'bedroom'], [/욕실|화장실/, 'bathroom'], [/서재/, 'study'], [/매장|상점|가게/, 'store'], [/아파트/, 'apartment'], [/주택|단독/, 'house'], [/정원|마당/, 'garden'],
  ];
  const KIND_WORDS = [[/교육/, 'educational'], [/어린이|아동/, "children's"], [/독립/, 'independent'], [/대형/, 'large'], [/작은|소형/, 'small']];
  function venue(text, outside) {
    const hit = VENUES.find(([re]) => re.test(text));
    if (!hit) return '';
    const name = [...words(KIND_WORDS, text), hit[1]].join(' ');
    return outside || /room|kitchen|space|study|lobby|garden$/.test(name) ? name : `${name} interior`;
  }
  // "카페 느낌으로"는 분위기 요청이지 이 공간이 카페라는 뜻이 아니다.
  const venueInRequest = (t) => (/(?:느낌|분위기|스타일|처럼|같은)/.test(t) ? '' : venue(t) && t);

  const uniq = (a) => [...new Set(a)];
  const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);

  function ranges(nums) {
    const out = [];
    nums.forEach((n) => {
      const last = out[out.length - 1];
      if (last && last[1] === n - 1) last[1] = n; else out.push([n, n]);
    });
    return list(out.map(([a, b]) => (a === b ? `${a}` : `${a}–${b}`)));
  }
  const imgs = (nums) => `Image${nums.length > 1 ? 's' : ''} ${ranges(nums)}`;

  // 절 단위로 나눠 "유지"와 "변경"을 구분한다. 한국어는 동사가 뒤에, 영어는 앞에 온다.
  function clauses(request) {
    const korean = /[가-힣]/.test(request);
    const raw = request
      .split(/[,.;\n]+|\bbut\b|\band\b|\bwhile\b|(?<=(?<![로광창참최보])고|하며|면서|하되|지만)\s+/i)
      .map((s) => s.trim()).filter(Boolean);
    const verb = (s) => LOCK.test(s) || FORBID.test(s) || REAL.test(s)
      || (korean ? /줘|주세요|[하되]고|바꾸|바꿔|으로|처럼|해$|화$|변경|교체|적용/.test(s) : /\b(?:make|change|turn|add|remove|replace|relight|put|use|set)\b/i.test(s));
    const out = [];
    if (korean) {
      let held = '';
      raw.forEach((s, i) => {
        if (!verb(s) && i < raw.length - 1) held += `${s}, `; else { out.push(held + s); held = ''; }
      });
    } else raw.forEach((s) => (verb(s) || !out.length ? out.push(s) : (out[out.length - 1] += `, ${s}`)));
    return out.map((text) => ({ text, type: LOCK.test(text) ? 'lock' : FORBID.test(text) ? 'forbid' : 'change' }));
  }

  function detectScope(change, hasRequest) {
    const only = (w) => new RegExp(`(?:${w})[^\\s,]{0,4}?만(?:\\s|$)|only (?:the )?(?:${w})|(?:${w}) only`, 'i').test(change);
    const mats = Object.values(MATERIALS).filter(([re]) => re.test(change));
    const real = REAL.test(change) || /광고|캠페인|카탈로그|에디토리얼/.test(change);
    if (PROBLEMS.some(([, re]) => re.test(change))) return 'local';
    if (only('배경|하늘|background|sky')) return 'background';
    if (only('조명|빛|시간대|light(?:ing)?')) return 'relight';
    if (only('재질|소재|질감|마감|material|texture') || (mats.length && mats.some(([re]) => only(re.source)))) return 'material';
    if (new RegExp(`${ART}[^,.]*(?:교체|바꿔|바꾸|삽입|넣|적용|입혀|복원|보정)|(?:replace|insert|apply|put)[^,.]*${ART}`, 'i').test(change)) return 'artwork';
    if (real) return 'realize';
    if (/배경|background/i.test(change)) return 'background';
    if (OPEN_CHANGES[4][1].test(change) || /보정|수정|고쳐|복원|되돌|\b(?:fix|repair|restore)\b/i.test(change)) return 'local';
    if (OPEN_CHANGES[3][1].test(change) && words(COLORS, change).length) return 'local';
    if (ELEMENTS.lighting.match.test(change) || DIRECTIVES.some((d) => d[1] === 'lighting' && d[2].test(change))) return 'relight';
    if (ELEMENTS.material.match.test(change) || mats.length) return 'material';
    return hasRequest ? null : 'realize';
  }

  // 앱이 이해한 낱말을 지우고 남는 것이 있으면 원문을 그대로 전달한다.
  const KNOWN = [
    ...DIRECTIVES.map((d) => d[2]), ...Object.values(MATERIALS).map((m) => m[0]), ...VIEWS.map((v) => v[0]), ...PROBLEMS.map((p) => p[1]),
    ...PLACES.map((n) => n[0]), ...NOUNS.map((n) => n[0]), ...COLORS.map((n) => n[0]), ...Object.values(ELEMENTS).map((e) => e.match),
    ...Object.values(SUBJECTS).map((x) => x.match).filter(Boolean), ...Object.values(KINDS).map((x) => x.match).filter(Boolean),
    /직접|측광|측면광|직사광|실사화?|사진|이미지|원본|고정|유지|그대로|보존|지켜|변경|바꿔|바꾸|바꿀|만들어|교체|적용|처럼|같이|같은|느낌|분위기|전체|자연스럽게|자연스러운|예쁘게|멋지게|이쁘게|고쳐|수정|보정|복원|새로운|새로|다른|각도|구도|대표 ?컷|장면|들어오는|비추는|추가|제거|지워|지우|없애|넣어|넣고|놓아|놓고|심어|빼고|빼|보여|보이는|보이게|되어|됐어|졌어|해 ?줘|해 ?주세요|주세요|줘|하고|하되|하며|해서|부탁|진짜|그냥|좀|조금|더|너무|새|본|잡아|말고|말아|마|지|않게|않고|넣지|만들지|하지|들어가|날/g,
  ].map((re) => new RegExp(re.source, re.flags.includes('i') ? 'gi' : 'g'));
  function hasResidue(text) {
    let t = text.replace(/\b(?:make|turn|into|look|like|real|realistic|photo-?realistic|photo(?:graph)?|render|image|picture|please|it|its|this|that|the|an?|to|of|in|as|is|be|with|but|and|only|just|keep|preserve|maintain|lock|retain|fixed|unchanged|same|exact|change|replace|set|put|everything|else|natural|soft)\b/gi, ' ');
    KNOWN.forEach((re) => { t = t.replace(re, ' '); });
    return t.split(/\s+/).some((w) => w.replace(/[^가-힣a-z0-9]/gi, '').replace(/^(?:으로|에서|하고|하게|들|이|가|을|를|은|는|의|와|과|로|만|도|에|고|한|해|된|어|요|게|화)+$/, '') !== '');
  }
  const words = (table, text) => table.filter(([re]) => re.test(text)).map(([, en]) => en);

  function analyze(state) {
    const typed = (state.request || '').replace(/[①-⑳]|(?:^|\s)\d+[.)]\s/g, ', ').replace(/^[\s,]+|[\s,]+$/g, '').replace(/,\s*,/g, ',').trim();
    const picked = (state.picks || []).map((id) => LIB.BY_ID[id]).filter(Boolean);
    const said = clauses(typed);
    // 시점을 고정했으면 새 구도 요청을, 고정하지 않았어도 '천장이 더 보이게'는 문장에 넣지 않는다.
    const held = (state.locks || {}).camera === true || picked.some((p) => (p.keep || []).includes('camera')) || said.some((p) => p.type === 'lock' && ELEMENTS.camera.match.test(p.text));
    const moves = (p) => p.type !== 'lock' && (REFRAME.test(p.text) || (held && p.type === 'change' && (OPEN_CHANGES[0][1].test(p.text) || VIEWS.some(([re]) => re.test(p.text)))));
    // 쉼표로 함께 적은 다른 말(‘흐린 날’)은 남긴다.
    const all = said.flatMap((p) => (moves(p) ? p.text.split(',').map((t) => ({ ...p, text: t.trim() })).filter((x) => x.text) : [p]));
    const reframe = all.filter(moves).map((p) => p.text);
    const parts = all.filter((p) => !moves(p));
    const request = reframe.length ? parts.map((p) => p.text).join(', ') : typed;
    const changeText = parts.filter((p) => p.type === 'change').map((p) => p.text).join(', ');
    const preset = PRESETS[state.preset] ? state.preset : 'auto';
    const images = (state.images || []).map((im, i) => ({ ...im, n: i + 1 }));
    const names = images.filter((i) => i.role === 'source' || i.role === 'target').map((i) => i.name).join(' ');
    const main = context(images).base;
    const seen = main ? readSeen(main.seen || byHand(main.hand), { ...main, called: main.called || venueInRequest(request) }) : null;
    const scopePick = picked.find((p) => p.scope);
    if (seen && !main.seen) seen.kind = 'unknown';
    if (seen && /\.skp\b/i.test(main.name)) seen.kind = 'viewport'; // 스케치업 파일에서 직접 캡처한 화면이다
    // 직접 고른 값, 요청, 이미지에서 본 것, 파일명 순으로 따른다.
    const pick = (table, chosen, text, observed) => {
      if (chosen && chosen !== 'auto') return { id: chosen, basis: 'user' };
      const find = (t) => Object.keys(table).find((k) => table[k].match && table[k].match.test(t));
      if (!find(text) && observed) return { id: observed, basis: 'seen' };
      const hit = find(text) || (table === SUBJECTS ? '' : find(names)); // 파일명만 보고 업종이나 대상을 단정하지 않는다
      return hit ? { id: hit, basis: 'assumed' } : { id: Object.keys(table)[0], basis: 'none' };
    };

    const kind = pick(KINDS, state.kind, request, seen && seen.kind);
    let detected = detectScope(changeText, Boolean(request));
    // 모델링 캡처에 "흐린 날"이라고만 적으면 실사화하면서 흐린 날로 만들라는 뜻이다. "빛만"처럼 한정하면 그 부분만 바꾼다.
    if (seen && kind.id !== 'photo' && ['relight', 'material', 'background'].includes(detected) && !/만(?:\s|$)|\bonly\b/i.test(changeText)) detected = 'realize';
    const scope = PRESETS[preset].scope ? { id: PRESETS[preset].scope, basis: 'user' }
      : state.scope && state.scope !== 'auto' ? { id: state.scope, basis: 'user' }
        : scopePick && !/만(?:\s|$)|\bonly\b/i.test(changeText) ? { id: scopePick.scope, basis: 'user' }
        : { id: detected || 'realize', basis: detected && request ? 'request' : 'assumed' };
    const subject = preset === 'shelf' || preset === 'cover' ? { id: 'books', basis: 'user' } : pick(SUBJECTS, state.subject, `${request} ${(main && main.called) || ''} ${state.facts || ''}`, seen && seen.subject);

    let directives = DIRECTIVES.filter((d) => d[2].test(changeText))
      .map(([id, element, , en, ko, time]) => ({ id, element, en, ko, time, lib: LIB.BY_ID[DIR_LIB[id]] }));
    // "오전 자연광"처럼 구체적인 시간대가 있으면 일반 자연광은 뺀다.
    if (directives.filter((d) => d.time).length > 1) directives = directives.filter((d) => d.id !== 'daylight');
    // "스튜디오 배경"은 조명이 아니라 배경 요청이다.
    if (scope.id === 'background') directives = directives.map((d) => (d.id === 'studio' ? { ...d, element: 'background', en: 'a seamless neutral studio backdrop', ko: '스튜디오 배경' } : d));
    // 고른 프리셋을 합친다. 요청에 적은 빛과 부딪치면 요청을 따른다.
    const skipped = []; const narrow = preset === 'shelf' || preset === 'cover';
    const picks = narrow ? [] : picked.filter((p) => {
      const over = directives.find((d) => d.lib && d.lib !== p && LIB.clashes(d.lib, p));
      if (over) skipped.push(`요청의 ‘${over.ko}’을 따르고 ‘${p.ko}’ 프리셋은 넣지 않았습니다.`);
      return !over && !directives.some((d) => d.lib === p);
    });
    const info = { ...lightInfo(seen, main, request), ...spaceInfo(seen, main) };
    picks.filter((p) => p.cat === 'light').forEach((p) => directives.push({ id: p.id, element: 'lighting', en: lineOf(p, info), ko: p.ko, time: p.group === 'time', lib: p }));
    if (preset === 'hero' && !directives.some((d) => d.time)) {
      const [id, element, , en, ko, time] = DIRECTIVES[0];
      directives.unshift({ id, element, en, ko, time, lib: LIB.BY_ID.morning });
    }
    const outside = narrow && (directives.some((d) => d.element) || OPEN_CHANGES[0][1].test(changeText));
    if (narrow) directives = [];
    const found = Object.entries(MATERIALS).filter(([id, [re]]) => re.test(changeText) || (seen && seen.materials.includes(id) && (main.materials || []).includes(id)));
    // "오크 목재"는 오크 하나로 말한다.
    const finishes = picks.filter((p) => p.cat === 'material');
    const materials = found.filter(([, [, en]]) => !finishes.some((p) => p.mat === en)).filter(([id]) => id !== 'wood' || !found.some(([k]) => k === 'oak' || k === 'walnut')).map(([, [, en, ko]]) => ({ en, ko }));
    const open = narrow ? [] : OPEN_CHANGES.filter(([, re]) => re.test(changeText)).map(([e]) => e)
      .filter((e) => !(e === 'objects' && scope.id === 'artwork'));

    const viewPick = picks.find((p) => p.view);
    if (!open.includes('camera') && picks.some((p) => p.on === 'camera')) open.push('camera');
    if (!narrow && !open.includes('camera') && VIEWS.some(([re]) => re.test(changeText))) open.push('camera');

    const askedLocks = uniq([...parts.filter((p) => p.type === 'lock')
      .flatMap((p) => Object.keys(ELEMENTS).filter((k) => ELEMENTS[k].match.test(p.text))), ...picks.flatMap((p) => p.keep || [])]);
    const asked = uniq([...open, ...directives.map((d) => d.element).filter(Boolean)]);
    const contradictions = asked.filter((e) => askedLocks.includes(e));

    const freed = new Set([...SCOPES[scope.id].frees.filter((e) => !askedLocks.includes(e)), ...asked]);
    if (state.placeholderColors) { freed.add('color'); }
    const overrides = state.locks || {};
    const locks = {};
    Object.keys(ELEMENTS).forEach((e) => { locks[e] = e in overrides ? Boolean(overrides[e]) : !freed.has(e); });
    const blocked = asked.filter((e) => overrides[e] === true);
    directives = directives.filter((d) => !d.element || !locks[d.element]);
    const active = picks.filter((p) => !p.on || !locks[p.on]);
    picks.filter((p) => !active.includes(p) && !blocked.includes(p.on)).forEach((p) => skipped.push(`‘${p.ko}’ 프리셋은 지금 ${ELEMENTS[p.on].ko}을 고정하고 있어 넣지 않았습니다.`));
    active.filter((p) => p.cat === 'material').forEach((p) => materials.push({ en: p.mat, ko: p.ko, finish: lineOf(p, info), lib: p }));

    const problem = scope.id === 'local' && !narrow ? (PROBLEMS.find(([, re]) => re.test(changeText)) || [scopePick && scopePick.id === 'repair' ? 'shape' : undefined])[0] : undefined;
    // 새 구도: 요청에 각도가 있으면 그대로, 없으면 대상에 맞는 후보 중 하나
    let view = null; let viewOptions = [];
    if (open.includes('camera') && !locks.camera) {
      const hit = VIEWS.find(([re]) => re.test(changeText));
      if (hit) view = { en: hit[1], ko: hit[2] };
      else if (viewPick) view = viewPick.view;
      else if (picks.some((p) => p.id === 'verticals')) view = null;
      else if (!images.some((i) => i.role === 'composition')) { viewOptions = VIEW_OPTIONS[subject.id]; view = viewOptions[state.view === 1 ? 1 : 0]; }
    }
    const quote = request && !outside && (hasResidue(request) || open.length || contradictions.length || scope.id === 'local' || parts.some((p) => p.type === 'forbid'));
    return {
      request, parts, changeText, preset, images, scope, subject, kind, directives, materials,
      locks, askedLocks, asked, contradictions, blocked, open: open.filter((e) => !locks[e]), quote: Boolean(quote), outside,
      // 재질은 모델링 색만으로 확정할 수 없어, 요청에 없을 때만 사용자에게 고르게 한다.
      seen, askMaterials: seen && kind.id !== 'photo' && subject.id !== 'package' && ['realize', 'material'].includes(scope.id) && !Object.values(MATERIALS).some(([re]) => re.test(changeText)) ? seen.materials.map((id) => ({ id, ko: MATERIALS[id][2], on: (main.materials || []).includes(id) })) : [],
      problem, view, viewOptions, region: (state.region || '').trim(), picks: active, skipped, light: info,
      reframe, surfaces: surfaceLines(state.surfaces),
      libs: uniq([...directives.map((d) => d.lib).filter(Boolean), ...active]), scopePick,
      tool: TOOLS[state.tool] ? state.tool : 'chatgpt',
    };
  }


  // 빛 문장에 넣을 값. 창과 방향은 이미지나 사용자가 확인한 것만 쓴다.
  function lightInfo(seen, main, request) {
    const at = seen && seen.kind !== 'photo' ? seen.opening : null;
    const asked = words(DIRECTIONS, request)[0];
    const side = asked ? (/left|right/.exec(asked) || [''])[0] : (at && at.side) || '';
    return {
      thru: asked ? ` ${asked}` : at ? ` through ${at.en}` : '', open: at && !asked ? `the existing ${at.en.replace(/^the /, '')}` : '',
      side, far: FLIP[side] || '', B: `Image ${main ? main.n : 1}`, shelf: Boolean(seen && seen.shelf),
    };
  }

  // 이 컷에서 확인한 천장, 앞쪽 좌석, 안쪽 서가. 스케치업 시점이면 모델에서 잰 값(frame), 이미지면 두 번의 답이 같은 것만 쓴다.
  function spaceInfo(seen, main) {
    const f = main && main.frame;
    const on = seen ? seen.features.filter((x) => x.on) : [];
    const off = seen ? seen.features.filter((x) => !x.on) : [];
    const is = (re) => (x) => re.test(x.thing || x.en);
    const SEAT = /table|chair|sofa|bench|seat/;
    const inside = Boolean(seen && !seen.object && seen.view !== 'outside');
    const seat = on.find(is(SEAT));
    const near = inside && (seat || !off.some(is(SEAT))) && (f && f.seat > 0.015 ? true : Boolean(seat && seat.depth === 'front' && !(f && f.front < 0.02)));
    const fore = near ? (seat ? seat.en.replace(/ on the (?:left|right)$/, '') : 'the seating') : '';
    const ceiling = inside && (f ? f.ceiling > 0.04 : Boolean(seen.ceiling)) && seen.view !== 'top';
    const middle = (on.find((x) => x.depth === 'middle' && !SEAT.test(x.thing || x.en) && x.id !== 'shelf' && x.id !== 'glass') || {}).en || '';
    const shelf = Boolean(inside && seen.shelf && on.some((x) => /shel/.test(x.en)));
    const glass = on.some(is(/glaz|window|glass/));
    return {
      ceiling, measured: Boolean(f), steps: ceiling && Boolean(f ? f.step : seen.steps), contact: ceiling && Boolean(f && f.contact), fixtures: ceiling && Boolean(f && f.light > 0.0005),
      fore, middle, list, openTop: inside && !ceiling && (seen.view === 'top' || Boolean(f && f.ceiling < 0.01 && f.pitch < -12)),
      eye: Boolean(f && f.high > 1.1 && f.high < 1.9 && Math.abs(f.pitch) < 10), pitch: f ? f.pitch : null, floor: f ? f.floor : null,
      parts: [ceiling && 'the ceiling', fore && 'the seating', glass && 'the windows', shelf && 'the bookshelves'].filter(Boolean),
    };
  }

  // 사용자가 적은 부위별 마감. "반사 유광 강화마루" → glossy reflective laminate wood flooring
  const FINISH_WORDS = [[/무광|매트/, 'matte'], [/반광|새틴/, 'satin'], [/유광|광택/, 'glossy'], [/반사/, 'reflective']];
  const FINISH_NOUNS = [[/강화 ?마루/, 'laminate wood flooring'], [/원목 ?마루|마루/, 'wood flooring'], [/월넛/, 'walnut'], [/오크|참나무/, 'oak'], [/원목|목재|우드|나무/, 'wood'], [/페인트|도장/, 'paint'], [/벽지/, 'wallpaper'], [/테라조/, 'terrazzo'], [/대리석/, 'marble'], [/석재/, 'stone'], [/타일/, 'tile'], [/콘크리트/, 'concrete'], [/카펫/, 'carpet'], [/벽돌/, 'brick'], [/유리/, 'glass'], [/금속|스틸|메탈/, 'metal'], [/톤/, 'tone']];
  const SURFACES = { floor: ['Floor', '바닥'], wall: ['Walls', '벽'], ceiling: ['Ceiling', '천장'], other: ['Other finishes', '기타'] };
  function finishOf(text) {
    const t = text.trim().replace(/"/g, "'");
    if (!/[가-힣]/.test(t)) return t;
    if (/(?:현재|기존|원본)[^,]*(?:유지|그대로)/.test(t)) return 'keep as in the source';
    const rest = [...FINISH_WORDS, ...FINISH_NOUNS, ...COLORS].reduce((s, [re]) => s.replace(re, ' '), t).replace(/색|의|으로|로|마감|느낌/g, ' ').trim();
    const noun = words(FINISH_NOUNS, t).slice(0, 1);
    return rest ? `"${t}" (user's wording)` : [...words(FINISH_WORDS, t), ...words(COLORS, t), ...noun].join(' ');
  }
  const surfaceLines = (surfaces = {}) => Object.entries(SURFACES).filter(([k]) => (surfaces[k] || '').trim()).map(([k, [en]]) => ({ id: k, en: `${en}: ${finishOf(surfaces[k])}.` }));

  /* ── 이미지에서 본 것 ──
     vision/main.swift가 같은 질문을 원본과 좌우 반전본에 한 번씩 한다.
     두 답이 일치한 물체만 쓰고, 좌우는 반전본에서 실제로 뒤집혔을 때만 쓴다. */
  const FAMILY = [
    ['glass', /glaz|glass|window/, 'glazing', '유리창'], ['door', /\bdoor|entrance/, 'door', '문'], ['shelf', /shel[fv]|bookcase/, 'shelves', '선반'], ['plant', /plant|tree|flower|shrub|bush|leaf|leaves/, 'plants', '식물'],
    ['sofa', /sofa|couch/, 'sofas', '소파'], ['chair', /chair|stool/, 'chairs', '의자'], ['table', /table|desk/, 'table', '테이블'], ['book', /book(?!shel|case)/, 'books', '책'],
    ['armrest', /\barm/, 'armrests', '팔걸이'], ['backrest', /\bback/, 'backrest', '등받이'], ['seat', /\bseat/, 'seat', '좌판'], ['leg', /\bleg/, 'legs', '다리'], ['roof', /roof/, 'roof', '지붕'], ['column', /column|pillar/, 'columns', '기둥'], ['stair', /stair/, 'stairs', '계단'],
    ['counter', /counter/, 'counter', '카운터'], ['light', /lamp|pendant|chandelier/, 'light fixtures', '조명 기구'], ['parking', /parking/, 'parking lot', '주차장'], ['cap', /\b(?:cap|lid)\b/, 'cap', '뚜껑'],
    ['house', /\b(?:house|cabin)/, 'house', '집'], ['fence', /fence/, 'fence', '울타리'], ['path', /\bpath|walkway/, 'path', '길'], ['stone', /\bstone|\brock/, 'stones', '돌'],
  ];
  // 대상 자체이거나 너무 막연해서 고정 조건이 되지 못하는 말. 글자는 따로 다룬다.
  const VAGUE = /\b(?:buildings?|walls?|ground|floors?|ceilings?|background|sky|rooms?|furniture|objects?|things?|surfaces?|images?|models?|parts?|text|letters?|lettering|words?|logos?|circles?|shapes?|frames?|wood|fabric|upholstery|metal|paper|plastic|leather|structure)$/;
  const families = (t) => { const hit = FAMILY.filter(([, re]) => re.test(t)).map(([id]) => id); return hit.length ? hit : [t.split(' ').pop().replace(/s$/, '')]; };
  const common = (a, b) => { const fb = families(b); return families(a).find((f) => fb.includes(f)); };
  const clean = (t) => String(t || '').toLowerCase().replace(/[^a-z\- ]/g, ' ').replace(/^\s*(?:the|an?)\s+/, '').replace(/\s+/g, ' ').trim();
  const agreed = (a, b) => (a.replace(/[ -]/g, '') === b.replace(/[ -]/g, '') ? a : a === `${b}s` ? a : b === `${a}s` ? b : (FAMILY.find(([id]) => id === common(a, b)) || [])[2] || a.split(' ').pop());
  const FLIP = { left: 'right', right: 'left' };
  const VIEW_OF = { 'perspective view inside a room': 'room', 'outside view of a building': 'outside', 'aerial view down into a model without a roof': 'top', 'object seen from the front only': 'front', 'object seen at an angle with a front and a side': 'angle' };
  const VIEW_KO = { room: '실내 투시', outside: '건물 바깥', top: '위에서 내려다본 시점', front: '정면', angle: '앞면과 옆면이 보이는 사선' };
  const SIDE_KO = { left: '왼쪽 ', right: '오른쪽 ' };
  const koOf = (t) => /\btrees?$/.test(t) ? '나무' : /glass doors?/.test(t) ? '유리문' : /book ?shel/.test(t) ? '책장' : (FAMILY.find(([id]) => id === families(t)[0]) || [])[3] || t;

  // 사용자가 적은 항목. "왼쪽 책장" → the bookshelves on the left
  function written(text) {
    const t = text.trim().replace(/"/g, "'");
    const side = /왼쪽|좌측|\bleft\b/i.test(t) ? 'left' : /오른쪽|우측|\bright\b/i.test(t) ? 'right' : '';
    const bare = t.replace(/왼쪽에?|좌측에?|오른쪽에?|우측에?|\b(?:on the )?(?:left|right)\b/gi, '').replace(/^\s*the\s+/i, '').trim();
    const same = FAMILY.find(([, , , ko]) => ko === bare);
    const nouns = words(NOUNS, bare);
    const thing = same ? same[2] : !/[가-힣]/.test(bare) ? bare : nouns.length && !hasResidue(bare) ? ox(nouns) : '';
    return { en: thing ? `the ${thing}${side ? ` on the ${side}` : ''}` : `the part the user calls "${t}"`, ko: t, thing, side: thing ? side : '', from: 'user' };
  }

  // 겉모습만으로 정할 수 없는 용도. 모델이 테이블과 의자만 보고도 식당, 교실이라고 답한다.
  const PURPOSE = /living|waiting|conference|meeting|reading|restaurant|caf[eé]|dining|\bbars?\b|library|book|class|school|office|shop|store|market|lobby|hotel|clinic|hospital|studio|lounge|layout|gallery|museum|showroom|apartment|floor plan/;
  const PLACE = /outdoor|patio|garden|deck|yard|terrace|house|building|area|room|interior|kitchen|hall|lounge|library|plan/;

  // 자동 분석을 쓸 수 없을 때 사용자가 직접 고른 시점. 고르지 않은 것은 있다고도 없다고도 하지 않는다.
  function byHand(hand) {
    if (!hand || !VIEW_KO[hand.view]) return null;
    const pass = { items: [], relation: { things: '', relation: 'standing alone', anchor: '' }, materials: [], glazing: 'none', shelves: { holds: 'cannot tell', gaps: 'cannot tell' }, seating: 'cannot tell', ceiling: { visible: hand.ceiling ? 'a large part' : 'cannot tell', shape: 'cannot tell' }, subject: '' };
    return { subject: '', kind: '', view: Object.keys(VIEW_OF).find((k) => VIEW_OF[k] === hand.view), original: pass, mirrored: pass, texts: [] };
  }

  function readSeen(raw, { dropped = [], edited = {}, added = [], called = '', above, frame } = {}) {
    if (!raw || raw.error || !raw.original || !raw.mirrored) return null;
    const { original: o, mirrored: m } = raw;
    const name = clean(raw.subject); const again = clean(m.subject);
    // 스케치업에서 직접 잡은 화면은 카메라 값으로 안다. 이미지뿐이면 모델의 답을 쓴다.
    let view = above ? 'top' : VIEW_OF[raw.view] || 'angle';
    if (above === false && view === 'top') view = 'room';
    if ((view === 'front' || view === 'angle') && PLACE.test(name)) view = /outdoor|patio|garden|deck|yard|terrace|house|building/.test(name) ? 'outside' : 'room';
    const object = view === 'front' || view === 'angle';
    // 물체는 여럿이어도 단수로 답할 때가 많아, 관계를 물은 답("desks and chairs")에 나온 말로 단수와 복수를 정한다.
    const said = [o.relation, m.relation].flatMap((r) => `${r.things},${r.anchor}`.toLowerCase().split(/,| and /)).map(clean).filter(Boolean);
    const named = (t) => {
      const known = FAMILY.find(([id]) => id === families(t)[0]);
      if (!known || / /.test(t)) return t;
      return said.find((w) => w.replace(/s$/, '') === t.replace(/s$/, '')) || { tree: 'trees', bookshelf: 'bookshelves' }[t] || known[2];
    };
    const find = (t) => Object.keys(SUBJECTS).find((k) => SUBJECTS[k].match && SUBJECTS[k].match.test(t));
    // 책이 꽂힌 선반은 두 번 중 한 번 이상 책이라고 답하고, 선반 자체는 두 번 다 보였을 때만 인정한다.
    const shelfIn = (pass) => /book|goods|nothing/.test(pass.shelves.holds) || pass.items.some((i) => families(clean(i.thing)).includes('shelf'));
    // 스케치업 파일에 책장이라고 적힌 물체가 이 화면에 보이면, 그림에서 놓쳤어도 있는 것이다.
    const named3d = !object && Boolean(frame && frame.shelf > 0.015);
    const both = !object && shelfIn(o) && shelfIn(m); const shelf = both || named3d;
    const holds = [o.shelves.holds, m.shelves.holds];
    const books = named3d || (both && holds.some((h) => /^books/.test(h)) && !holds.some((h) => /^goods/.test(h)));
    const gaps = both ? [o, m].filter((x) => x.shelves.gaps === 'yes' || /^nothing/.test(x.shelves.holds)).length : 0;
    const seated = !object && [o, m].every((x) => /chairs at tables|both/.test(x.seating));
    const subject = view === 'outside' ? 'exterior' : !object ? (books ? 'books' : 'interior') : find(name) || 'product';

    const left = m.items.map((i) => ({ ...i, thing: clean(i.thing) }));
    const items = [];
    o.items.map((i) => ({ ...i, thing: clean(i.thing) })).forEach((i) => {
      const same = left.filter((x) => common(i.thing, x.thing));
      const x = same.find((y) => y.side === (FLIP[i.side] || i.side)) || same[0];
      if (!x) return;
      left.splice(left.indexOf(x), 1);
      const en = named(agreed(i.thing, x.thing));
      if (VAGUE.test(en) || (object && common(en, name)) || items.some((y) => common(y.en, en))) return;
      // 양쪽에 다 있는 것과 여러 군데 흩어지는 식물은 한쪽에 있다고 적지 않는다.
      const at = (pass, side) => pass.some((y) => y.side === side && common(clean(y.thing), en));
      const both = at(o.items, FLIP[i.side]) && at(m.items, i.side);
      const side = !object && !both && families(en)[0] !== 'plant' && FLIP[i.side] === x.side ? i.side : '';
      items.push({ id: families(en)[0], en: `the ${en}${side ? ` on the ${side}` : ''}`, ko: `${SIDE_KO[side] || ''}${koOf(en)}`, thing: en, side, depth: i.depth === x.depth ? i.depth : '', sure: x.side === (FLIP[i.side] || i.side) });
    });
    // 없는 물체를 두 번 다 말해도 위치까지 맞는 일은 드물다. 위치가 맞은 것이 둘 이상이면 그것만 쓴다.
    if (items.filter((i) => i.sure).length > 1) items.splice(0, items.length, ...items.filter((i) => i.sure));
    // 창은 있는지, 어느 쪽인지를 따로 물었다.
    const pane = o.glazing !== 'none' && (FLIP[o.glazing] || o.glazing) === m.glazing ? o.glazing : '';
    if (pane && !object && !items.some((i) => i.id === 'glass')) items.push({ id: 'glass', en: `the glazing${FLIP[pane] ? ` on the ${pane}` : ''}`, ko: `${SIDE_KO[pane] || ''}유리창`, thing: 'glazing', side: FLIP[pane] ? pane : '' });

    // 관계는 물체, 관계, 기준이 모두 일치할 때만 쓴다.
    const [a, b] = [o.relation, m.relation].map((x) => ({ ...x, things: clean(x.things.split(/,| and /)[0]), anchor: clean(x.anchor.split(/,| and /)[0]) }));
    const RELATION = { 'arranged around': ['around', '둘레의'], facing: ['facing', '쪽을 향한'], 'in rows along': ['in rows along', '을 따라 놓인'], 'on both sides of': ['on both sides of', '양옆의'] };
    let group = null; let covers = [];
    if (!object && RELATION[a.relation] && a.relation === b.relation && common(a.things, b.things) && common(a.anchor, b.anchor) && !VAGUE.test(a.things) && !VAGUE.test(a.anchor)) {
      const own = items.find((i) => common(i.thing, a.things)); const at = items.find((i) => common(i.thing, a.anchor));
      const things = own ? own.thing : agreed(a.things, b.things); const anchor = at ? at.thing : agreed(a.anchor, b.anchor);
      const [en, ko] = RELATION[a.relation];
      covers = [own, at].filter(Boolean).map((i) => i.id);
      group = { id: 'group', en: `the ${things} ${en} the ${anchor}`, ko: `${koOf(anchor)} ${ko} ${koOf(things)}`, depth: own ? own.depth : '' };
      [own, at].filter(Boolean).forEach((i) => items.splice(items.indexOf(i), 1));
    }

    const texts = (raw.texts || []).filter((t) => /\p{L}{2}/u.test(t.text));
    // 제품 앞면의 큰 글자만 따옴표로 옮긴다. 진열된 책처럼 가려진 글자는 잘려 읽히므로 옮기지 않는다.
    const readable = ['package', 'product'].includes(subject) ? texts.filter((t) => t.height >= 0.03 && /^[\p{L}\p{N} .,'&-]+$/u.test(t.text)).sort((x, y) => y.height - x.height).slice(0, 2).sort((x, y) => texts.indexOf(x) - texts.indexOf(y)).map((t) => t.text.trim()) : [];
    const print = texts.length ? [{ id: 'print', en: readable.length ? `the printed ${readable.map((t) => `"${t}"`).join(' and ')} lettering and graphics` : 'the printed lettering and graphics', ko: readable.length ? `인쇄된 ${readable.map((t) => `‘${t}’`).join(', ')}` : '인쇄된 글자' }] : [];

    const extra = [];
    const has = (id) => covers.includes(id) || items.some((i) => i.id === id);
    const shelfName = books ? 'bookshelves' : 'shelves';
    items.filter((i) => i.id === 'shelf').forEach((i) => { i.thing = shelfName; i.en = `the ${shelfName}${i.side ? ` on the ${i.side}` : ''}`; i.ko = `${SIDE_KO[i.side] || ''}${books ? '책장' : '선반'}`; extra.push(i); items.splice(items.indexOf(i), 1); });
    if (group && books) group.en = group.en.replace('the shelves', 'the bookshelves');
    if (shelf && !extra.length && !covers.includes('shelf')) extra.push({ id: 'shelf', en: `the ${shelfName}`, ko: books ? '책장' : '선반', thing: shelfName, side: '' });
    if (gaps === 2) extra.push({ id: 'gaps', en: 'the empty shelf compartments', ko: '선반의 빈 칸', thing: 'empty shelf compartments', side: '' });
    if (seated && covers.includes('table')) { if (!has('chair')) extra.push({ id: 'chair', en: 'the chairs', ko: '의자', thing: 'chairs', side: '' }); } else if (seated) {
      const at = items.filter((i) => ['table', 'chair'].includes(i.id)); const table = (at.find((i) => i.id === 'table') || { thing: 'tables' }).thing;
      const depth = at.length && at.every((i) => i.depth === at[0].depth) ? at[0].depth : '';
      for (let i = items.length - 1; i >= 0; i--) if (['table', 'chair'].includes(items[i].id)) items.splice(i, 1);
      extra.push({ id: 'seats', en: `the ${table} and chairs`, ko: '테이블과 의자', thing: `${table} and chairs`, side: '', depth });
    }
    const found = [...(object ? print : []), ...(group ? [group] : []), ...extra, ...items, ...(object ? [] : print)].slice(0, object ? 4 : 5);
    const all = [
      ...added.map((t, i) => ({ id: `user-${i}`, ...written(t), on: true })),
      ...found.map((f) => ({ ...f, from: 'seen', ...(edited[f.id] ? written(edited[f.id]) : {}), on: !dropped.includes(f.id) })),
    ];
    // 한 번만 보였거나 두 답이 어긋난 것. 문장에는 넣지 않고 사용자가 맞다고 하면 넣는다.
    const known = (id) => [...found.map((f) => f.id), ...covers, ...(seated ? ['table', 'chair', 'seat', 'leg'] : []), ...(object ? FAMILY.map(([x]) => x) : [])].includes(id);
    const unsure = uniq([
      ...(gaps === 1 ? ['빈 칸'] : []),
      ...[...o.items, ...m.items].map((i) => FAMILY.find(([id, re]) => re.test(clean(i.thing)) && !known(id))).filter(Boolean).map((f) => f[3]),
    ]).filter((t) => !added.includes(t)).slice(0, 3);
    // 창은 이미지에서 확인했거나 사용자가 적은 것만 빛의 통로로 쓴다.
    const opening = all.find((i) => i.on && /glass|glaz|window/.test(i.thing || '') && (i.from === 'user' ? view !== 'outside' : view === 'room')) || null;

    // 공간 이름: 사용자가 정한 것, 두 답이 같고 용도를 단정하지 않는 것, 보이는 것으로 한 서술 순
    const own = called && (venue(called, view === 'outside') || (/[가-힣]/.test(called) ? `space the user calls "${called.replace(/"/g, "'")}"` : clean(called)));
    const agree = name.split(' ').some((w) => w.length > 2 && again.split(' ').includes(w));
    const told = object ? name : own ? '' : agree && !PURPOSE.test(name) ? name : '';
    const parts = uniq([shelf && shelfName, seated && 'tables', !seated && all.some((f) => f.id === 'sofa' || /sofa/.test(f.thing || '') || /sofa/.test(f.en)) && 'sofas'].filter(Boolean)).slice(0, 2);
    const plain = object ? 'object' : view === 'outside' ? (/building/.test(name) ? 'building' : /patio|garden|deck|outdoor|yard|terrace/.test(`${name} ${again}`) ? 'outdoor space' : 'building exterior') : 'interior';
    const described = `${plain}${parts.length ? ` with ${parts.join(' and ')}` : ''}`;
    const drawn = raw.kind === 'line drawing' && view !== 'top';
    return {
      view, viewKo: VIEW_KO[view], object, subject, kind: raw.kind === 'realistic photograph' ? 'photo' : drawn ? 'drawing' : 'viewport',
      ceiling: !object && view === 'room' && [o, m].every((x) => /part/.test(x.ceiling?.visible || '')),
      steps: !object && view === 'room' && [o, m].every((x) => x.ceiling?.shape === 'planes at clearly different heights'),
      name: own || told || described, nameFrom: own ? 'user' : told ? 'seen' : 'described', shelf,
      // 확정할 수 없어 문장에서 단정하지 않는 것
      unknown: [...(own || told ? [] : ['공간의 용도']), '재질의 종류', ...(books ? ['책 제목'] : []), '정확한 렌즈와 치수'],
      unsure, features: all, opening, texts: texts.map((t) => t.text), smallText: texts.some((t) => t.height < 0.03),
      materials: object ? o.materials.filter((x) => m.materials.includes(x) && MATERIALS[x]) : [],
    };
  }

  const byRole = (images, role) => images.filter((i) => i.role === role);

  // 전체 실사화와 책장 보정은 원본 디자인이, 나머지 부분 편집은 편집 대상이 형태의 기준이다.
  function authorities(a, ctx) {
    const design = ctx.source || ctx.base;
    const composition = byRole(a.images, 'composition')[0];
    const whole = a.scope.id === 'realize' || ctx.fix;
    return { form: whole || a.preset === 'shelf' ? design : ctx.base, camera: composition || (whole ? design : ctx.base) };
  }

  const lockLines = (a, ctx) => lockPairs(a, ctx).map(([, text]) => text);
  function lockPairs(a, ctx) {
    const L = a.locks;
    const { form, camera } = authorities(a, ctx);
    const out = [];
    const beyond = a.preset === 'shelf' ? ' outside the shelving and display units' : '';
    const art = usesArtwork(a);
    if (L.camera) out.push(['camera', `Camera: same position, height, direction, field of view, perspective lines, crop and aspect ratio as Image ${camera.n}.`]);
    if (L.geometry) out.push(['form', `Form: ${GEOMETRY[a.subject.id]} match Image ${form.n}.`]);
    if (L.layout) out.push(['form', `Placement: every object${beyond} keeps its position, orientation, spacing and overlap order; empty areas stay empty.`]);
    if (L.objects) out.push(['form', `Inventory: the same objects in the same quantities${beyond}, with nothing added, removed, merged or duplicated.`]);
    if (L.color) out.push(['form', `Colour: each part${beyond} keeps its own hue and relative brightness${art ? ', except faces that receive the supplied artwork' : ''}.`]);
    if (L.material) out.push(['material', `Materials: each surface${beyond} keeps its current material, pattern scale and finish.`]);
    if (L.lighting) out.push(['lighting', 'Lighting: light direction, time of day, shadow layout, exposure and white balance stay the same.']);
    if (L.background) out.push(['form', a.scope.id === 'realize' ? 'Background: keep what is already there; do not extend or replace it.' : 'Background: unchanged.']);
    if (art) out.push(['print', 'Printed graphics not covered by the supplied artwork keep their wording, design, position and size.']);
    else if (L.text) out.push(['print', 'Printed graphics: lettering, logos and labels keep their wording, design, position and size.']);
    return out;
  }

  const usesArtwork = (a) => byRole(a.images, 'artwork').length > 0 && (a.scope.id === 'realize' || a.scope.id === 'artwork');

  function imageLines(a, ctx) {
    const { source, base } = ctx;
    const L = a.locks;
    const { form, camera } = authorities(a, ctx);
    const says = (im) => {
      const part = im === form ? [L.geometry && 'shapes', L.layout && 'placement'].filter(Boolean) : [];
      const all = [...(im === camera && L.camera ? ['camera', 'framing'] : []), ...part];
      return all.length ? ` It is the authority for ${list(all)}${a.preset === 'shelf' && part.length ? ' of the shelving and display units' : ''}.` : '';
    };
    const lines = [];
    const grouped = new Set();
    a.images.forEach((im) => {
      const where = im.note ? ` Use it for: ${im.note.trim()}.` : '';
      if (im === base && im.role === 'source') lines.push(`Image ${im.n}: the image to edit.${says(im)}`);
      else if (im === base) lines.push(`Image ${im.n}: the existing result to edit.${says(im)}`);
      else if (im === source) lines.push(im.role === 'target' ? `Image ${im.n}: the image before this edit, used for comparison.${says(im)}` : a.kind.id === 'photo' ? `Image ${im.n}: the original photo.${says(im)}` : `Image ${im.n}: the original design.${says(im)} Do not copy its drawing style.`);
      else if (im.role === 'source' || im.role === 'target') lines.push(`Image ${im.n}: another view of the same subject, for checking form only. Do not copy its camera.`);
      else if (im.role === 'style') lines.push(`Image ${im.n}: reference for ${L.lighting ? 'surface feel and tonal range' : 'light quality, tonal range and surface feel'} only. Do not take its camera, layout, objects or text.${where}`);
      else if (im.role === 'material') lines.push(`Image ${im.n}: finish sample. Take its colour, grain and gloss only.${where || ' Apply it only to the matching surface.'}`);
      else if (im.role === 'composition') lines.push(`Image ${im.n}: reference for camera position and framing only. Do not take its objects, materials or light.`);
      else if (im.role === 'display') lines.push(`Image ${im.n}: reference for how items overlap, lean and show thickness. It is not a source for printed artwork, titles or colours.${where}`);
      else if (im.role === 'artwork' && !usesArtwork(a) && !ctx.fix) lines.push(`Image ${im.n}: not used in this edit. Leave its content out of the result.`);
      else if (im.role === 'artwork' && im.note) lines.push(`Image ${im.n}: finished print artwork.${where}`);
      else if (im.role === 'artwork' && !grouped.has('artwork')) {
        grouped.add('artwork');
        const nums = byRole(a.images, 'artwork').filter((x) => !x.note).map((x) => x.n);
        lines.push(`${imgs(nums)}: finished print artwork, ${nums.length > 1 ? 'one design per image' : 'used as supplied'}.`);
      }
    });
    return lines;
  }

  function artworkLines(a) {
    if (!usesArtwork(a)) return [];
    const art = byRole(a.images, 'artwork').map((i) => i.n);
    const noun = a.subject.id === 'books' ? 'book cover' : 'printed face';
    return [
      `Place the artwork from ${imgs(art)} on existing ${noun}s only, following each face's perspective, light and overlaps.`,
      'Keep every supplied design whole: illustration, title wording, series code, colour band, logo and proportions. Do not redraw, respell, mirror, crop or blend designs.',
      'Where a face is small or far away, let fine lettering soften naturally. Do not enlarge the object or add substitute characters.',
    ];
  }

  // 무엇을 바꾸는지(task), 빛(light), 인쇄와 국소 편집(text)으로 나눠 낸다.
  function changeLines(a, ctx) {
    const { source, base } = ctx;
    const out = []; const lit = []; const text = []; const extra = []; // extra: 사용자가 따로 요청한 변경
    const B = `Image ${base.n}`;
    const lights = a.directives.filter((d) => d.element === 'lighting'); const light = lights.filter((d) => !d.lib).map((d) => d.en);
    const back = a.directives.filter((d) => d.element === 'background').map((d) => d.en);
    const styles = byRole(a.images, 'style');
    const s = a.scope.id;

    if (a.preset === 'shelf' && source) {
      out.push(
        `Edit only the shelving and display units in ${B} so they match the design in Image ${source.n}.`,
        'Restore the partitions, compartment count and shelf heights, and the frames of the display units.',
        `Compartments that are empty in Image ${source.n} are empty again; do not fill them with books.`,
        'Restore the finish colour of each panel and frame, and the position, lean and grouping of the books.',
      );
      return { task: out, light: lit, text, extra };
    }
    if (a.preset === 'cover') {
      out.push(`Edit only the selected printed book faces in ${B}. Each book keeps its size, position, perspective and the parts hidden by other objects.`);
      return { task: out, light: lit, text: artworkLines(a), extra };
    }

    if (s === 'realize') out.push(`Turn ${B} into a photorealistic image, as if the same subject had been built and photographed from this exact view.`.replace('this exact view', a.locks.camera ? 'this exact view' : 'the requested view'));
    if (s === 'relight') out.push(`Change only the lighting in ${B}, together with the shadows and reflections that follow from it.`);
    if (s === 'material') {
      out.push(a.materials.length
        ? `Change only the ${list(a.materials.map((m) => m.en))} surfaces in ${B} so they look like the real material under the existing light. Leave other surfaces alone.`
        : `Change only the surface finish named in the request in ${B}. Leave other surfaces alone.`);
    }
    if (s === 'background') out.push(`Replace only the background of ${B}. Keep the subject's outline intact, including thin parts and gaps.`);
    if (s === 'local' && a.problem) out.push(FAILURES[a.problem].line({ T: B, O: source && source !== base ? `Image ${source.n}` : '', art: [], where: '' }));
    else if (s === 'local') out.push(`Edit only ${a.region ? `this area of ${B}: ${a.region}` : `the part of ${B} named in the request`}. Leave the rest of the image as it is.`);
    if (s === 'artwork') out.push(`Edit only the printed faces named in the request in ${B}.`);

    lights.filter((d) => d.lib).forEach((d) => lit.push(...sayOf(d.lib, a.light)));
    if (light.length) lit.push(`Light: ${list(light)}${a.light.thru}.`);
    else if (lights.some((d) => d.time)) { /* 위에서 적었다 */ } else if (!a.locks.lighting && styles.length) lit.push(`Light: follow the light quality of ${imgs(styles.map((i) => i.n))}.`);
    else if (s === 'realize' && !a.locks.lighting) lit.push(a.light.open ? `Soft neutral daylight enters through ${a.light.open}; the space is brightest there and falls off gradually.` : `Light: follow the light direction visible in ${B}; if there is none, use soft neutral daylight.`);
    if (lights.length && styles.length) lit.push(`If ${imgs(styles.map((i) => i.n))} and this light differ, follow the light described here.`);
    if (back.length) extra.push(s === 'background' ? `New background: ${list(back)}.` : `Surroundings: ${list(back)}, shown only where the outdoors is already visible.`);
    if (s === 'background') extra.push('Match the new background to the subject: same camera height and horizon, matching light direction, and a soft contact shadow where the subject rests.');
    text.push(...artworkLines(a));
    a.directives.filter((d) => !d.element).forEach((d) => extra.push(d.en));
    if (a.preset === 'hero') out.push('Image type: hero photograph. Guide the eye with exposure and light balance only; do not move, add or resize anything for this effect.');
    return { task: out, light: lit, text, extra };
  }

  function treatmentLines(a, ctx) {
    const s = a.scope.id;
    const finish = a.picks.filter((p) => p.cat === 'material').flatMap((p) => sayOf(p, a.light));
    if (s !== 'realize' && s !== 'material') return finish;
    const out = [...finish, ...DETAIL[a.subject.id]];
    if (finish.length) out.push('Apply these finishes only to parts that already read as that material in the source; do not change one material into another.');
    if (a.seen && s === 'realize') out.push('Where the model colour does not tell the material, keep that colour with a plain matte finish; do not upgrade it.');
    if (a.surfaces.length) out.push(...a.surfaces.map((x) => x.en), 'These named finishes come from the user and replace the model colours on those surfaces only.');
    return out;
  }

  function finishLines(a, ctx) {
    const s = a.scope.id; const out = [];
    if (s === 'realize') {
      out.push('Contact: small dark contact shadows where objects touch, softening with distance; bright and dark surfaces both keep detail.');
      if (a.locks.camera) out.push('Focus: depth of field natural for this framing, with no added blur.');
      const B = `Image ${(ctx.source || ctx.base).n}`;
      const tidy = 'remove only outline strokes, axes, guides, selection marks and flat shading. Real dark frames, gaps and joints stay.';
      if (a.kind.id === 'viewport') out.push(`${B} is a 3D view: ${tidy}`);
      else if (a.kind.id === 'drawing') out.push(`${B} is a drawing: read its lines as edges of real objects, then ${tidy}`);
      else if (a.kind.id === 'unknown') out.push(`If ${B} is a 3D view or drawing, ${tidy}`);
    }
    return out;
  }

  function section(title, lines, numbered) {
    return lines.length ? `${title}\n${lines.map((l, i) => `${numbered ? `${i + 1}.` : '-'} ${l}`).join('\n')}` : '';
  }

  function context(images) {
    const source = byRole(images, 'source')[0];
    const target = byRole(images, 'target')[0];
    return { source, target, base: target || source };
  }

  function ratioText(im) {
    if (!im || !im.w || !im.h) return '';
    const r = im.w / im.h;
    const common = [[1, 1], [5, 4], [4, 3], [3, 2], [16, 9], [2, 1], [21, 9], [3, 1], [4, 5], [3, 4], [2, 3], [9, 16]];
    const [x, y] = common.reduce((p, c) => (Math.abs(Math.log(c[0] / c[1] / r)) < Math.abs(Math.log(p[0] / p[1] / r)) ? c : p));
    const exact = Math.abs(x / y / r - 1) < 0.015;
    return exact ? `${x}:${y} (${im.w}×${im.h})` : `${im.w}×${im.h}, 가장 가까운 표준 비율은 ${x}:${y}`;
  }

  function notices(a, state, ctx) {
    const out = [];
    const add = (level, text) => out.push({ level, text });
    const tool = TOOLS[a.tool];
    const ko = (e) => ELEMENTS[e].ko;
    if (!ctx.base) add('error', a.images.length ? '원본이나 편집 대상 역할의 이미지가 한 장 필요합니다. 첨부 목록에서 역할을 바꿔 주세요.' : '원본 이미지를 먼저 넣어 주세요.');
    (PRESETS[a.preset].needs || []).forEach((r) => {
      if (!byRole(a.images, r).length) add('error', `${PRESETS[a.preset].ko}에는 ‘${ROLES[r].ko}’ 이미지가 필요합니다.`);
    });
    if (a.scope.basis === 'assumed' && a.request) add('warn', '요청에서 편집 범위를 찾지 못해 전체 실사화로 가정했습니다. 다르면 편집 범위를 바꿔 주세요.');
    a.contradictions.filter((e) => !a.blocked.includes(e)).forEach((e) => add('warn', `요청에 ‘${ko(e)}’ 유지와 변경이 함께 있습니다. 변경을 따르고 고정 문구는 뺐습니다.`));
    a.blocked.forEach((e) => add('warn', `직접 고정한 ‘${ko(e)}’ 때문에 요청의 해당 변경은 프롬프트에 넣지 않았습니다.`));
    const released = a.open.filter((e) => !SCOPES[a.scope.id].frees.includes(e));
    if (released.length) add('info', `요청에 맞춰 ${released.map((e) => `‘${ko(e)}’`).join(', ')} 고정을 풀었습니다.`);
    if (FRAGILE.test(a.changeText)) add('warn', '요청에 창, 문, 도로 같은 구조물이 있습니다. 원본에 실제로 보이는지 확인하세요. 없는 구조물을 적으면 모델이 새로 만들 수 있습니다.');

    const art = byRole(a.images, 'artwork');
    if ((a.scope.id === 'artwork' || a.askedLocks.includes('text')) && !art.length && a.preset !== 'cover') add('warn', '글자나 로고가 정확해야 한다면 교체용 원본 그래픽을 추가하세요. 프롬프트만으로는 철자와 모양이 보존되지 않을 수 있습니다.');
    if (a.outside) add('warn', `${PRESETS[a.preset].ko}에서는 조명, 배경, 시점 변경을 다루지 않아 요청 문장을 프롬프트에 넣지 않았습니다. 따로 나눠 작업하세요.`);
    if (art.length && !usesArtwork(a)) add('warn', `‘${SCOPES[a.scope.id].ko}’ 범위에서는 교체용 원본 그래픽을 쓰지 않습니다. 이번 첨부에서 빼거나 편집 범위를 바꾸세요.`);
    else if (art.length) add('info', '이미지 생성으로 원본 글자가 정확히 보존된다고 보장할 수 없습니다. 결과에서 철자와 모양을 확인하세요.');
    a.skipped.forEach((t) => add('warn', t));
    const fromModel = Boolean(ctx.base && ctx.base.frame); const live = Boolean(ctx.base && ctx.base.live); const emphasis = a.picks.some((p) => p.id === 'ceiling-depth' || p.id === 'reading-hero');
    const how = fromModel ? '‘시점 다시 잡기’에서 ‘천장·공간감 강조’로 화면을 먼저 바꾸세요.' : live ? 'SketchUp에서 새 시점을 선택하고 다시 가져오세요.' : '모델링 프로그램에서 내려보는 각도를 낮춰 다시 캡처해 주세요.';
    if (a.reframe.length) add('warn', `‘${a.reframe.join(', ')}’은 프롬프트에 넣지 않았습니다. 캡처에 없는 부분은 모델이 지어냅니다. ${how}`);
    if (emphasis && a.seen && !a.light.ceiling) add('warn', ctx.base.seen ? `이 캡처에는 천장이 거의 보이지 않아 천장 문장을 넣지 않았습니다. ${how}` : '천장 문장을 넣지 않았습니다. 천장이 보인다면 ‘천장이 보임’을 눌러 주세요.');
    if (a.seen && !a.light.thru && a.seen.view !== 'outside') a.libs.filter((p) => p.needs === 'opening').forEach((p) => add('warn', `창이 확인되지 않아 ‘${p.ko}’에 창 방향을 적지 않았습니다. 창이 보인다면 ‘이미지에서 본 것’에 ‘왼쪽 창’처럼 추가하세요.`));
    if (a.scopePick && a.scopePick.region && !a.region && !a.request) add('warn', '고칠 부분을 아직 적지 않았습니다. 아래 ‘고칠 위치’에 예를 들어 ‘왼쪽 책장’이라고 적어 주세요.');
    if (a.scopePick && a.scopePick.id === 'repair' && !ctx.target) add('warn', '복구하려면 받은 결과 이미지를 ‘편집 대상’으로 추가하세요. 지금은 원본만 있습니다.');
    if (byRole(a.images, 'composition').length) add('info', '카메라는 구도 참고 이미지를 따릅니다. 원본과 시점이 크게 다르면 가려졌던 부분을 모델이 추측합니다.');
    ['source', 'target'].forEach((r) => { if (byRole(a.images, r).length > 1) add('warn', `‘${ROLES[r].ko}’ 이미지가 ${byRole(a.images, r).length}장입니다. 첫 번째만 기준으로 쓰고 나머지는 형태 확인용으로 적었습니다.`); });
    if (a.images.some((i) => i.guessed)) add('warn', '역할을 추정한 이미지가 있습니다. 첨부 목록에서 확인해 주세요.');

    const seen = new Map();
    a.images.forEach((i) => { if (i.hash) seen.set(i.hash, [...(seen.get(i.hash) || []), i]); });
    [...seen.values()].filter((g) => g.length > 1).forEach((g) => add('warn', `같은 파일이 ${g.map((i) => `${i.n}번(${ROLES[i.role].ko})`).join(', ')}에 들어 있습니다.`));
    const max = state.limit || tool.maxImages;
    if (max && a.images.length > max) add('warn', `첨부 ${a.images.length}장이 한도 ${max}장을 ${a.images.length - max}장 넘습니다. 파일은 빼지 않았습니다. 이번 컷에 보이는 그래픽만 남기거나 여러 번 나눠 작업하세요.`);
    a.images.filter((i) => tool.maxMB && i.size > tool.maxMB * 1e6).forEach((i) => add('warn', `${i.n}번 파일은 ${(i.size / 1e6).toFixed(1)}MB입니다. ${tool.ko}의 안내 한도 ${tool.maxMB}MB를 넘습니다.`));
    if (state.resolution && tool.resolutions && !tool.resolutions.includes(state.resolution)) add('warn', `${tool.ko}에서 ${state.resolution} 출력 선택은 확인되지 않아 설정에서 뺐습니다. ${tool.resolutionNote}`);
    return out;
  }

  function settings(a, state, ctx) {
    const tool = TOOLS[a.tool];
    const out = [];
    const ratio = ratioText(ctx.source || ctx.base);
    if (ratio && a.locks.camera) out.push(`원본 비율: ${ratio}`);
    out.push(...tool.settings.always);
    if (['local', 'artwork', 'background'].includes(a.scope.id)) out.push(...tool.settings.local);
    if (a.scope.id === 'relight' && tool.settings.relight) out.push(...tool.settings.relight);
    if (state.resolution && (!tool.resolutions || tool.resolutions.includes(state.resolution))) out.push(`출력 해상도: ${state.resolution}${tool.resolutionNote ? `. ${tool.resolutionNote}` : ' (도구에서 지원하는지 확인하세요)'}`);
    return out;
  }

  function attachmentList(images) {
    return images.map((i, k) => ({ id: i.id, n: k + 1, name: i.name, role: i.role, roleKo: i.roleKo || ROLES[i.role].ko, note: i.note || '' }));
  }

  // 책, 패키지, 로고, 첨부한 표지가 이 컷에서 중요한 경우에만 인쇄물 섹션을 쓴다.
  const printMatters = (a) => usesArtwork(a) || ['books', 'package'].includes(a.subject.id) || a.askedLocks.includes('text') || Boolean(a.seen && a.seen.features.some((f) => f.on && f.id === 'print')) || a.scope.id === 'artwork';
  const hasBooks = (a) => a.subject.id === 'books' && a.preset !== 'cover';
  function bookLines(a, B) {
    if (!hasBooks(a)) return [];
    const rear = a.light.shelf ? ' On the rear shelves the copies stay separate from each other even in shadow.' : '';
    return [`Each book or booklet visible in ${B} stays a separate volume with its own outline, cover plane, thickness, direction and overlap.${rear}`];
  }

  // 카메라와 깊이 순서. 이 컷에서 확인한 것만 적는다.
  function compositionLines(a, ctx) {
    const o = a.light; const { seen } = a; const B = `Image ${ctx.base.n}`; const out = [];
    if (a.view) return [`New camera: ${a.view.en}. Parts hidden in ${B} stay plain and consistent with what is visible.`, ...a.picks.filter((p) => p.cat === 'camera').flatMap((p) => sayOf(p, o))];
    if (seen && a.locks.camera) {
      const what = { top: 'an elevated view looking down into the space', outside: 'an outside view', front: 'a straight-on view of the front', angle: 'a three-quarter view showing the front and one side' }[seen.view] || (o.eye ? 'an eye-level view into the space' : o.pitch !== null && o.pitch < -12 ? 'a view into the space from above eye level' : 'a perspective view inside the space');
      out.push(`${B} is ${what}. Render exactly this frame.`);
    }
    if (o.fore && o.shelf) out.push(`Depth order: ${o.fore} in the foreground, ${o.middle ? `${o.middle} in the middle, ` : ''}the bookshelves behind. Keep their overlaps and relative sizes.`);
    out.push(...a.picks.filter((p) => p.cat === 'camera').flatMap((p) => sayOf(p, o)), ...a.picks.flatMap((p) => sayOf(p, o, 'compose')));
    return out;
  }

  function ceilingLines(a, B) {
    const o = a.light;
    if (!o.ceiling) return [];
    return [
      o.steps ? `Ceiling: keep every visible plane, the height difference between planes, and the line and length of each step${o.contact ? ', and where the columns meet the ceiling' : ''}.` : o.measured ? `Ceiling: keep the visible plane, its edges and where it meets the walls${o.contact ? ' and columns' : ''}. Do not add steps.` : 'Ceiling: keep every plane as shown, with its edges, any difference in height, and where it meets the walls.',
      ...(o.fixtures ? ['Light fixtures already on the ceiling keep their count, size and position.'] : []),
    ];
  }
  // 이 컷에서 실제로 생기기 쉬운 오류만 적는다.
  function negativeLines(a, ctx, printed, asked) {
    const o = a.light; const B = `Image ${ctx.base.n}`; const L = a.locks; const whole = a.scope.id === 'realize';
    const shelves = Boolean(a.seen && a.seen.features.some((f) => f.on && /shel/.test(f.en))) || a.preset === 'shelf';
    return [
      `No windows, doors, fixtures, furniture, plants, people, decorations or text that ${B} does not show${ctx.source && ctx.source !== ctx.base ? ` and Image ${ctx.source.n} does not supply` : ''}. If something named in this prompt is not visible there, leave that area as it is.${asked ? ' The changes under ADDITIONAL OR CUSTOM DETAILS are the only exception.' : ''}`,
      ...(L.camera ? ['No different camera position, crop or frame edges.'] : []),
      ...(o.openTop ? [`No ceiling over the space: ${B} shows the model open from above.`] : []),
      ...(o.ceiling ? [`No changed ceiling: no extra steps, coves, beams, recessed lights or pendants that ${B} does not show.`] : []),
      ...(shelves ? [L.layout ? 'No rearranged, resized or merged shelves, and no books or props placed in empty compartments.' : 'No books or props placed in empty compartments.'] : []),
      ...(hasBooks(a) && !usesArtwork(a) ? ['No invented letters on titles that are too small to read; they stay soft. No book enlarged or added to make it readable.'] : []),
      ...(printed ? ['No smeared, warped or melted print, and no fake lettering.'] : []),
      ...(whole ? [`Avoid ${list(['lens distortion', 'exaggerated colour', 'light without a source', 'uniform plastic surfaces', ...(L.geometry ? ['any change of shape'] : [])])}.`] : []),
    ];
  }
  function ceilingLight(a) {
    const o = a.light;
    if (!o.ceiling || !['realize', 'relight'].includes(a.scope.id)) return [];
    const strong = a.picks.some((p) => ['ceiling-depth', 'reading-hero'].includes(p.id));
    return [
      `Ceiling: brightness falls off naturally ${a.light.thru ? 'with distance from the opening' : 'away from the main light'}; bright planes keep tone and never blow out to blank white.`,
      ...(o.steps ? [`The planes at different heights separate by a small tonal difference, with a soft shadow at each step${strong ? ' so the height of the space is felt' : ''}.`] : strong ? ['A soft shadow where the ceiling meets the walls makes its height readable.'] : []),
    ];
  }

  function outputLine(a, ctx) {
    const im = ctx.source || ctx.base; const r = im && im.w && im.h ? ratioText(im).match(/^(\d+:\d+) \(/) : null;
    return `Output: one finished image${a.locks.camera ? ` in the same aspect ratio${r ? ` (${r[1]})` : ''}` : ''}, at the highest resolution the tool supports, without added captions, borders, watermarks or side-by-side comparisons.`;
  }

  function build(state) {
    const a = analyze(state);
    const ctx = context(a.images);
    const notes = notices(a, state, ctx);
    const common = {
      analysis: a, notices: notes, settings: ctx.base ? settings(a, state, ctx) : [], attachments: attachmentList(a.images),
      references: references(a, ctx), recommend: recommend(a),
      suggested: LIB.suggest(a.subject.id, { opening: Boolean(a.light.thru), target: Boolean(ctx.target) }, [...(state.picks || []), ...a.libs.map((p) => p.id)]),
    };
    if (notes.some((n) => n.level === 'error')) return { ...common, line: '', prompt: '', rules: [] };
    const line = oneLine(a, ctx, state);
    if (/(?:request|described as):? "/.test(line)) notes.push({ level: 'info', text: '영어로 옮기지 못한 표현은 요청 원문을 따옴표 안에 그대로 넣었습니다.' });

    const o = a.light; const B = `Image ${ctx.base.n}`;
    const facts = (state.facts || '').split('\n').map((t) => t.trim()).filter(Boolean);
    const locks = lockPairs(a, ctx); const locked = (key) => locks.filter(([k]) => k === key).map(([, text]) => text);
    const shown = a.seen ? a.seen.features.filter((f) => f.on) : [];
    const purposes = a.picks.filter((p) => p.cat === 'purpose');
    const { task, light, text, extra } = changeLines(a, ctx); const material = [];
    if (state.placeholderColors) material.push(`The flat colours in Image ${(ctx.source || ctx.base).n} are temporary labels for parts, not finishes. Use the finishes from the references or notes; where none is given, use a restrained neutral finish.`);
    if (a.quote) {
      const asked = a.parts.length > 1 ? a.parts.map((p, i) => `(${i + 1}) "${p.text.replace(/"/g, "'")}"`).join(' ') : `"${a.request.replace(/"/g, "'")}"`;
      extra.push(`User request in the original wording: ${asked}${a.blocked.length ? ` Skip any part of it that changes the ${list(a.blocked)}.` : ''}`);
    }
    const whole = a.scope.id === 'realize'; const printed = printMatters(a);
    const or = (lines, fallback) => (lines.length ? lines : [fallback]); // 아홉 항목은 늘 모두 나온다

    const sections = [
      ['TASK GOAL', [...purposes.filter((p) => p.group === 'purpose').flatMap((p) => sayOf(p, o)), ...task]],
      ['PRESERVE MODELING', [
        ...imageLines(a, ctx), ...(a.images.length > 1 ? [`If the images disagree, Image ${authorities(a, ctx).form.n} decides structure and placement${a.locks.camera ? `, and Image ${authorities(a, ctx).camera.n} decides the camera` : ''}.`] : []),
        ...(ctx.target ? [a.preset === 'shelf' ? `Everything in Image ${ctx.target.n} outside the shelving and display units stays as it is.` : `Everything in Image ${ctx.target.n} outside the requested change stays as it is.`] : []),
        ...(shown.length && a.locks.geometry && a.locks.layout ? [`Visible in ${B}, keep every one at its count and place: ${ox(shown.map((f) => f.en))}.`] : []),
        ...ceilingLines(a, B), ...locked('form'), ...bookLines(a, B),
        ...facts.map((t) => `User note about the source: ${t}`),
      ]],
      ['CAMERA ANGLE', or([...locked('camera'), ...compositionLines(a, ctx)], `Use the camera of ${B} except where the request changes it.`)],
      ['MATERIAL & TEXTURE', or([...material, ...locked('material'), ...treatmentLines(a, ctx), ...locked('print'), ...purposes.filter((p) => p.group === 'print').flatMap((p) => sayOf(p, o))], `Surfaces outside the request keep the finish they have in ${B}.`)],
      ['LIGHTING & MOOD', or([...light, ...(a.locks.lighting ? [] : ceilingLight(a)), ...locked('lighting')], `Use the light already in ${B}; add no new light source.`)],
      ['ADDITIONAL OR CUSTOM DETAILS', or([...extra, ...text], 'None requested. Add nothing beyond this prompt.')],
      ['RENDERING STYLE', [
        whole ? 'Finished photograph: neutral colour temperature unless the light above sets another, moderate contrast, detail in both highlights and shadows, natural sharpness.' : `The result shares the sharpness, contrast, grain and colour temperature of ${B}.`,
        ...a.picks.flatMap((p) => sayOf(p, o, 'finish')), ...(purposes.filter((p) => p.group === 'scope').flatMap((p) => sayOf(p, o))), ...finishLines(a, ctx),
      ]],
      ['NEGATIVE PROMPT', negativeLines(a, ctx, printed, extra.length + text.length > 0)],
      ['OUTPUT SPEC', [
        outputLine(a, ctx),
        ...uniq([
          ...(a.locks.camera ? [`The frame edges, horizon and perspective line up with Image ${authorities(a, ctx).camera.n}.`] : []),
          ...(shown.length && a.locks.objects ? [`Object counts match, including ${ox(shown.slice(0, 3).map((f) => f.en))}.`] : []),
          ...a.libs.map((p) => checkOf(p, o)).filter(Boolean),
        ]).map((t) => `Check: ${t}`),
      ]],
    ];
    const prompt = sections.map(([title, lines]) => section(title, lines, lines === sections[5][1] && extra.length + text.length > 0)).join('\n\n');

    const s = a.scope.id;
    const used = ['number', 'lock', 'exist', 'once', 'settings'];
    if (s === 'realize' || s === 'relight') used.push('light');
    if (s === 'realize' || s === 'material') used.push('surface');
    if (a.locks.camera) used.push('camera');
    if (state.placeholderColors) used.push('placeholder');
    if (a.images.some((i) => ['style', 'material', 'composition', 'display'].includes(i.role))) used.push('reference');
    if (facts.length) used.push('facts');
    if (s === 'local' || s === 'artwork') used.push('local');
    if (s === 'background') used.push('background');
    if (byRole(a.images, 'artwork').length || a.askedLocks.includes('text')) used.push('artwork');
    return { ...common, line, prompt, rules: used.filter((r) => RULES[r]) };
  }

  // 결과의 문제 → 그 부분만 고치는 한 줄(line)과 상세 문장(en).
  // needs: 다시 첨부할 참고 역할, original: 원본과 비교해야 하는가, region: 영역 지정이 도움이 되는가
  const REST = 'leaving everything else unchanged';
  const FAILURES = {
    camera: { ko: '구도가 틀어짐', needs: [], original: true, line: ({ T, O }) => (O ? `Realign only the framing and perspective of ${T} to match ${O}, leaving its materials, lighting, and objects unchanged.` : `Correct only the tilted framing and skewed perspective of ${T}, leaving its materials, lighting, and objects unchanged.`), en: (S) => `Framing has drifted. Return camera height, direction, perspective lines, crop and aspect ratio to Image ${S}.`, tip: '구도가 크게 틀어졌다면 새 대화에서 원본과 첫 프롬프트로 다시 시작하는 편이 낫습니다.' },
    text: { ko: '인쇄물이 뭉개짐', needs: ['artwork'], region: true, line: ({ T, O, art, where, faces = 'printed faces' }) => (art.length ? `Replace only the garbled printing on ${where || `the ${faces}`} in ${T} with the supplied artwork in ${imgs(art)}, matching each surface's perspective and light and ${REST}.` : `Repair only the garbled printing on ${where || `the ${faces}`} in ${T}${O ? ` to match the lettering in ${O}` : ' so the lettering and logos read cleanly'}, ${REST}.`), en: (S, art) => (art.length ? `Printed faces are garbled. Replace them with the supplied artwork from ${imgs(art)}, keeping wording, logo and proportions, and following each face's perspective. Let lettering that is too small to resolve stay soft; do not add substitute characters.` : `Printed faces are garbled. Match the lettering visible in Image ${S}. Let lettering that is too small to resolve stay soft; do not add substitute characters.`), tip: '글자 원본 파일을 함께 첨부하면 더 가까워집니다. 그래도 철자는 결과에서 직접 확인하세요.' },
    plastic: { ko: '재질이 플라스틱처럼 보임', needs: ['material'], region: true, line: ({ T, where, mats = [] }) => `Refine only ${where || (mats.length ? `the ${list(mats.map((m) => m.en))} surfaces` : 'the plastic-looking surfaces')} in ${T} with natural texture, varied roughness, and softer reflections, ${REST}.`, en: () => 'Surfaces look like uniform plastic. Give each material its own roughness and highlight shape, restore texture at real-world scale, and break up repeated patterns. Do not add dirt or wear.' },
    bright: { ko: '조명이 과함', needs: [], line: ({ T, where }) => `Reduce only the excessive light${where ? ` on ${where}` : ''} in ${T}, recovering highlight detail and natural contrast while leaving the camera, objects, and materials unchanged.`, en: () => 'Light is too strong. Lower the exposure of the brightest areas, recover highlight detail and keep natural contrast.' },
    shape: { ko: '원본과 형태가 다름', needs: [], original: true, region: true, line: ({ T, O, where }) => `Restore only ${where || 'the altered shapes'} in ${T}${O ? ` to match ${O}` : ' to their original proportions'}, ${REST}.`, en: (S) => `Forms differ from the design. Restore outlines, proportions, part counts, divisions and openings to match Image ${S}.`, tip: '형태가 반복해서 바뀌면 프롬프트의 한계입니다. 3D 렌더러로 먼저 출력한 이미지를 원본으로 쓰세요.' },
    added: { ko: '없던 물체가 생김', needs: [], original: true, region: true, line: ({ T, O, where }) => `Remove only ${where || 'the added objects'} from ${T}${O ? ` that do not exist in ${O}` : ''}, filling the area naturally and ${REST}.`, en: (S) => `Remove objects, fixtures and contents that do not exist in Image ${S}. Spaces that are empty there become empty again.` },
    missing: { ko: '물체가 빠지거나 합쳐짐', needs: [], original: true, region: true, line: ({ T, O, where }) => `Restore only ${where || 'the missing or merged objects'} in ${T}${O ? ` at the position and size shown in ${O}` : ''}, ${REST}.`, en: (S) => `Restore objects from Image ${S} that are missing or merged, at their original position, size and spacing.` },
    light: { ko: '빛과 그림자가 어색함', needs: ['style'], line: ({ T }) => `Correct only the lighting of ${T} to one consistent direction with natural contact shadows, leaving the camera, objects, and materials unchanged.`, en: () => 'Light is inconsistent. Use one main light direction, add small contact shadows where objects touch, and soften shadows with distance.' },
    color: { ko: '색이나 마감이 바뀜', needs: ['material'], original: true, region: true, line: ({ T, O, where }) => `Return only the colors and finishes of ${where || 'the changed parts'} in ${T} to ${O ? `those in ${O}` : 'their original values'}, ${REST}.`, en: (S) => `Finish colours have shifted. Return each part to its own colour and finish from Image ${S}, seen under the current light.` },
    fake: { ko: '과한 HDR, CG 느낌', needs: [], line: ({ T }) => `Tone down only the processing of ${T}, reducing halos, oversharpening, and saturation while leaving the camera, objects, and materials unchanged.`, en: () => 'The image looks over-processed. Reduce halos, oversharpening and saturation, and let highlights roll off gradually.' },
    background: { ko: '배경이 바뀜', needs: [], original: true, line: ({ T, O }) => `Restore only the background of ${T}${O ? ` to match ${O}` : ''}, leaving the subject unchanged.`, en: (S) => `The background has changed. Return it to what is visible in Image ${S}.` },
  };

  function buildFix(state, failed, result) {
    const a = analyze(state);
    const ids = failed.filter((f) => FAILURES[f]);
    const original = context(a.images).source || context(a.images).target;
    if (!ids.length || !original) return null;
    const needs = new Set(ids.flatMap((f) => FAILURES[f].needs));
    const hasArt = a.images.some((i) => i.role === 'artwork');
    const compare = ids.some((f) => FAILURES[f].original || (f === 'text' && !hasArt));
    const composition = byRole(a.images, 'composition')[0];
    const kept = a.images.filter((i) => (i === original && compare) || needs.has(i.role) || (ids.includes('camera') && i === composition));
    const images = [{ id: 'result', role: 'target', roleKo: '방금 받은 결과', name: (result && result.name) || '방금 받은 결과 이미지' }, ...kept]
      .map((i, k) => ({ ...i, n: k + 1 }));
    const S = compare ? images.find((i) => i.id === original.id).n : 1;
    const cam = (composition && images.find((i) => i.id === composition.id)) || { n: S };
    const art = byRole(images, 'artwork').map((i) => i.n);

    const ctx = { source: compare ? images.find((i) => i.n === S) : undefined, base: images[0], fix: true };
    const roleLines = imageLines({ ...a, images }, ctx);
    const achieved = a.directives.filter((d) => d.element && !(d.element === 'background' && ids.includes('background'))).map((d) => d.en);
    const fix = ids.map((f) => FAILURES[f].en(f === 'camera' ? cam.n : S, art));
    const conflict = { camera: 'camera', shape: 'geometry', color: 'color', background: 'background' };
    const restore = ids.map((f) => conflict[f]).filter(Boolean);
    const locks = { ...a.locks };
    restore.forEach((e) => { locks[e] = false; });
    if (ids.includes('missing') || ids.includes('added')) locks.objects = false;
    if (ids.includes('text')) locks.text = false;
    if (ids.includes('plastic') || ids.includes('color')) locks.material = false;
    if (ids.includes('light') || ids.includes('bright')) locks.lighting = false;
    const keep = lockLines({ ...a, images, locks }, ctx);
    if (achieved.length) keep.push(`The requested result stays: ${list(achieved)}.`);

    const prompt = [
      section('IMAGES', roleLines),
      section('FIX ONLY THIS', fix),
      section('KEEP', [`Everything already correct in Image 1 stays as it is.`, ...keep]),
      section('OUTPUT', ['Change nothing beyond the listed problems, and do not add new elements or text.', `Return one finished image${a.locks.camera ? ` in the aspect ratio of Image ${cam.n}` : ''}.`]),
    ].join('\n\n');
    const tips = uniq(ids.map((f) => FAILURES[f].tip).filter(Boolean));
    if (ids.length > 2) tips.unshift('문제를 한두 개씩 나눠 고치면 조건이 덜 흐려집니다.');
    const f = ids[0];
    const line = FAILURES[f].line({ T: images.length > 1 ? 'Image 1' : 'the uploaded image', O: compare ? `Image ${f === 'camera' ? cam.n : S}` : '', art, where: place((result && result.region) || ''), mats: a.materials, faces: a.subject.id === 'books' ? 'book covers' : undefined });
    return {
      line, prompt, tips, attachments: attachmentList(images), alternative: FAILURES[f].region ? MODELS.alternatives.fill : null,
      unused: a.images.filter((i) => !kept.includes(i)).map((i) => i.name),
    };
  }

  /* 한 줄 프롬프트: 대상, 바꿀 부분, 유지할 부분, 사진 느낌만 담는다. */
  const ox = (a) => (a.length < 3 ? a.join(' and ') : `${a.slice(0, -1).join(', ')}, and ${a[a.length - 1]}`);

  const LIGHT_LINE = {
    morning: 'soft late-morning daylight', noon: 'bright midday daylight', overcast: 'soft overcast daylight', sunset: 'warm low sunset light', evening: 'cool dusk light',
    night: 'night light from the existing fixtures', day: 'neutral daytime light', studio: 'soft studio light', daylight: 'natural daylight', backlit: 'controlled backlight',
  };
  const TONE_LINE = { warm: 'slightly warm tones', cool: 'slightly cool tones', bright: 'a brighter exposure', dark: 'a darker exposure' };
  const LOOK_LINE = { ad: 'a polished advertising photograph', editorial: 'a restrained editorial photograph', catalog: 'a clean catalogue photograph' };
  const SCENE_LINE = { snow: 'fresh snow outdoors', rain: 'rain-wet ground outdoors', fog: 'light outdoor fog' };
  const FINISH = {
    oak: 'natural oak grain', walnut: 'natural walnut grain', wood: 'natural wood grain', fabric: 'woven fabric texture', metal: 'realistic metal reflections', glass: 'clear glass reflections',
    concrete: 'real concrete texture', stone: 'natural stone veining', leather: 'natural leather grain', paper: 'fine paper texture', brick: 'real brick texture',
  };
  const DIRECTIONS = [[/왼쪽에서|좌측에서/, 'from the left'], [/오른쪽에서|우측에서/, 'from the right'], [/위에서 ?(?:비추|떨어|내려오)/, 'from above'], [/(?:창|창문)에서 ?(?:들어|비추)/, 'from the existing windows']];

  // 대상을 부르는 이름. 요청이나 선택한 유형에서만 가져온다.
  const NAMES = {
    general: [[/./, '']],
    books: [[/도서관/, 'library interior'], [/./, 'bookstore interior']],
    interior: [[/거실/, 'living room'], [/주방/, 'kitchen'], [/침실/, 'bedroom'], [/사무실/, 'office interior'], [/카페/, 'café interior'], [/매장/, 'store interior'], [/./, 'interior']],
    exterior: [[/주택/, 'house exterior'], [/./, 'building exterior']],
    furniture: [[/소파/, 'sofa'], [/의자/, 'chair'], [/테이블|탁자/, 'table'], [/책상/, 'desk'], [/침대/, 'bed'], [/수납장/, 'cabinet'], [/./, 'furniture']],
    package: [[/상자|박스/, 'box'], [/./, 'package']],
    product: [[/병(?=[을은이의\s]|$)/, 'bottle'], [/신발/, 'shoe'], [/시계/, 'watch'], [/화장품/, 'cosmetic product'], [/./, 'product']],
  };
  const FORM_LINE = {
    general: ['shapes'], books: ['architecture', 'shelving structure'], interior: ['architecture', 'furniture shapes'], exterior: ['massing', 'façade openings'],
    furniture: ['silhouette', 'proportions'], package: ['shape', 'proportions'], product: ['silhouette', 'proportions'],
  };
  const isObject = (a) => ['furniture', 'package', 'product'].includes(a.subject.id);

  // "왼쪽 책장" → the bookshelves on the left. 옮길 수 없으면 원문을 따옴표로 보낸다.
  function place(text) {
    const t = (text || '').trim();
    if (!t) return '';
    const nouns = words(NOUNS, t);
    if (!/[가-힣]/.test(t)) return t.replace(/"/g, "'");
    if (!nouns.length || hasResidue(t)) return `the area described as "${t.replace(/"/g, "'")}"`;
    return `the ${ox(nouns)}${words(PLACES, t).slice(0, 1).map((p) => ` ${p}`).join('')}`;
  }

  function targetName(a, ctx) {
    const names = NAMES[a.subject.id];
    if (a.seen && !['local', 'artwork'].includes(a.scope.id)) {
      const said = a.seen.object && (names.slice(0, -1).find(([re]) => re.test(a.request)) || [])[1];
      const what = (a.seen.nameFrom !== 'user' && said) || a.seen.name;
      const sketchup = /스케치업|sketchup|\.skp/i.test(`${a.request} ${ctx.base.name || ''}`);
      const medium = a.kind.id === 'photo' ? 'photo' : a.kind.id === 'drawing' ? 'sketch' : sketchup ? 'SketchUp view' : '3D model view';
      const of = `${a.seen.view === 'top' ? 'overhead ' : ''}${medium}${what ? ` of ${/^[aeiou]/.test(what) ? 'an' : 'a'} ${what}` : ''}`;
      return a.images.length > 1 ? `the ${of} in Image ${ctx.base.n}` : `this ${of}`;
    }
    let noun = ['local', 'artwork'].includes(a.scope.id) ? '' : (names.slice(0, -1).find(([re]) => re.test(a.request)) || names.find(([re]) => re.test(ctx.base.name || '-')))[1];
    if (a.kind.id === 'drawing') noun = `${noun} sketch`.trim();
    else if (a.kind.id === 'photo') noun = `${noun} photo`.trim();
    if (a.images.length > 1) return noun ? `the ${noun} in Image ${ctx.base.n}` : `Image ${ctx.base.n}`;
    return `the uploaded ${noun || 'image'}`;
  }

  function keepList(a, hasComposition) {
    const L = a.locks; const s = a.scope.id;
    const askedText = a.parts.filter((p) => p.type === 'lock').map((p) => p.text).join(' ');
    const asked = words(NOUNS, askedText).filter((n) => !['lettering', 'logo', 'label', 'package'].includes(n) && !(n === 'façade' && /개구부/.test(askedText)) && !(isObject(a) && !['leg structure', 'cushions', 'handles', 'cap'].includes(n)));
    const out = [];
    if (L.geometry) out.push(...FORM_LINE[a.subject.id]);
    out.push(...asked);
    if (L.layout && !isObject(a)) out.push('object placement');
    if (L.text && (a.askedLocks.includes('text') || a.subject.id === 'package') && !usesArtwork(a)) out.push('logo', 'lettering');
    if (L.color && a.askedLocks.includes('color')) out.push('colors');
    if (L.material && ['relight', 'background'].includes(s)) out.push('materials');
    if (L.lighting && a.askedLocks.includes('lighting')) out.push('lighting');
    if (L.camera && !hasComposition) out.push(...(isObject(a) ? ['camera angle'] : ['camera position', 'framing', 'perspective']));
    if (L.background && (a.askedLocks.includes('background') || (isObject(a) && s !== 'realize'))) out.push('background');
    return uniq(out);
  }

  // 이미지에서 본 것이 있으면 구도 조건 뒤에 실제로 보이는 특징을 2~4개 붙인다.
  function keeping(a, hasComposition, said = '') {
    const keep = keepList(a, hasComposition);
    if (!a.seen || a.subject.id === 'general') return keep.length ? `, keeping its exact ${ox(keep)}` : '';
    const L = a.locks; const { object, view, features } = a.seen;
    const own = ['camera position', 'camera angle', 'framing', 'perspective', 'object placement', ...FORM_LINE[a.subject.id]];
    const exact = [
      ...(L.camera && !hasComposition ? ['framing', { angle: 'three-quarter angle', front: 'straight-on front angle', top: 'top-down angle' }[view] || 'perspective'] : []),
      ...(L.geometry ? [object ? 'proportions' : view === 'outside' ? 'massing' : 'geometry'] : []),
      ...(L.layout && !object ? ['layout'] : []),
      ...keep.filter((k) => !own.includes(k) && !['logo', 'lettering'].includes(k)),
    ];
    const shown = L.geometry && L.layout && L.objects ? features.filter((f) => f.on && !said.includes(f.en) && (f.id !== 'print' || (L.text && !usesArtwork(a)))) : [];
    // 같은 쪽에 있는 것은 한 번에 부른다: the glazing and door on the right
    const things = [];
    shown.forEach((f, i) => {
      if (f.side && shown.slice(0, i).some((g) => g.side === f.side)) return;
      const same = f.side ? shown.filter((g) => g.side === f.side) : [];
      things.push(same.length > 1 ? `the ${ox(same.map((g) => g.thing))} on the ${f.side}` : object && i && f.id !== 'print' && shown[0].id !== 'print' ? f.en.replace(/^the /, '') : f.en);
    });
    if (a.picks.some((p) => p.id === 'keep-print') && !shown.some((f) => f.id === 'print') && !usesArtwork(a)) things.push('the printed covers and logos');
    if (!exact.length) return things.length ? `, preserving ${ox(things)}` : '';
    return `, preserving the exact ${ox(exact)}${things.length ? `, including ${ox(things)}` : ''}`;
  }

  function referenceClause(a, ctx) {
    const use = [];
    // 쓸 곳이 같은 이미지는 한 번에 묶어 부른다.
    const add = (role, what) => {
      const groups = new Map();
      byRole(a.images, role).forEach((i) => {
        const target = i.note ? place(i.note).replace(/^the area described as /, '') : what;
        groups.set(target, [...(groups.get(target) || []), i.n]);
      });
      groups.forEach((nums, target) => use.push(`${imgs(nums)} only for ${target}`));
    };
    add('composition', 'camera framing');
    if (a.scope.id !== 'artwork') add('style', a.locks.lighting ? 'surface feel' : 'lighting');
    add('material', 'material finish');
    add('display', 'how items overlap and lean');
    a.images.filter((i) => i !== ctx.base && (i.role === 'source' || i.role === 'target')).forEach((i) => use.push(`Image ${i.n} only to check shapes`));
    return use.length ? `, using ${ox(use)}` : '';
  }

  // 요청 절에서 물체 추가와 제거를 영어로 옮긴다.
  function objectEdits(a) {
    const out = [];
    a.parts.filter((p) => p.type === 'change' && OPEN_CHANGES[4][1].test(p.text)).forEach(({ text }) => {
      const nouns = words(NOUNS, text);
      if (nouns.length && !hasResidue(text)) out.push({ remove: /제거|지워|지우|없애/.test(text), what: `${ox(nouns)}${words(PLACES, text).slice(0, 1).map((p) => ` ${p}`).join('')}` });
    });
    return out;
  }

  function oneLine(a, ctx, state) {
    const T = targetName(a, ctx);
    const s = a.scope.id;
    const refs = referenceClause(a, ctx);
    const art = byRole(a.images, 'artwork').map((i) => i.n);
    // 이해하지 못한 절만 원문으로 남긴다. 고정과 충돌하는 요청은 화면에서 알리고 넣지 않는다.
    const unknown = a.outside || a.blocked.length ? [] : a.parts.filter((p) => hasResidue(p.text)).map((p) => p.text.replace(/"/g, "'"));
    const said = unknown.length ? `, following this request: "${unknown.join(', ')}"` : '';
    const faces = a.subject.id === 'books' ? 'book covers' : 'printed faces';

    if (a.preset === 'shelf') return `Restore only the shelving and display units in Image ${ctx.base.n} to match the compartments, empty slots, frames, and colors in Image ${ctx.source.n}${said}, leaving the camera, lighting, and everything else unchanged.`;
    if (s === 'artwork') {
      const where = place(a.region) || `the ${words(NOUNS, a.changeText).find((n) => ['book covers', 'label', 'logo', 'sign'].includes(n)) || faces}`;
      return art.length
        ? `Replace only the artwork on ${where} in ${T} with the supplied designs in ${imgs(art)}, matching each surface's perspective and light${refs}${said}, ${REST}.`
        : `Restore only the printing on ${where} in ${T} so the existing lettering and logos read cleanly${said}, ${REST}.`;
    }
    if (a.problem) {
      const other = ctx.source && ctx.source !== ctx.base ? `Image ${ctx.source.n}` : '';
      const noun = words(NOUNS, a.changeText).filter((n) => !['lettering', 'logo', 'label'].includes(n));
      const spot = a.region ? place(a.region) : noun.length ? `the ${ox(noun)}${words(PLACES, a.changeText).slice(0, 1).map((p) => ` ${p}`).join('')}` : '';
      return FAILURES[a.problem].line({ T, O: other, art, where: spot, mats: a.materials, faces });
    }
    const edits = objectEdits(a);
    if (s === 'local') {
      const color = words(COLORS, a.changeText)[0];
      const nouns = words(NOUNS, a.changeText);
      if (!unknown.length && edits.length) return `${ox(edits.map((e) => (e.remove ? `remove the ${e.what} from ${T}` : `add ${e.what} to ${T}`))).replace(/^./, (c) => c.toUpperCase())}, matching the surrounding perspective and light and ${REST}.`;
      if (!unknown.length && color && nouns.length) return `Change only the ${ox(nouns)}${words(PLACES, a.changeText).slice(0, 1).map((p) => ` ${p}`).join('')} in ${T} to ${color}, ${REST}.`;
      const where = place(a.region) || (nouns.length ? `the ${ox(nouns)}` : 'the area described');
      if (!a.request) return `Edit only ${place(a.region) || 'the selected object'} in ${T}${refs}, ${REST}.`;
      return `Edit only ${where} in ${T}${refs}, following this request: "${a.request.replace(/"/g, "'")}", ${REST}.`;
    }

    const ids = a.directives.map((d) => d.id);
    const dir = words(DIRECTIONS, a.changeText)[0];
    // 빛의 방향은 이미지에서 확인한 개구부만 따른다. 조명 참고가 있거나 조명을 고정했으면 만들지 않는다.
    const opening = a.seen && a.seen.opening && a.kind.id !== 'photo' ? ` through ${a.seen.opening.en}` : '';
    const lit = a.directives.filter((d) => d.element === 'lighting');
    const light = lit.filter((d) => d.time || LIGHT_LINE[d.id]).map((d) => (d.lib ? lineOf(d.lib, a.light) : `${LIGHT_LINE[d.id]}${a.light.thru}`));
    const touches = lit.filter((d) => d.lib && !d.time && !LIGHT_LINE[d.id]).map((d) => lineOf(d.lib, a.light));
    const base = a.seen && a.kind.id !== 'photo' && s === 'realize' && !light.length && !dir && !a.locks.lighting && !byRole(a.images, 'style').length
      ? (opening ? ` in soft daylight${opening}` : a.seen.view === 'outside' ? ' in natural daylight' : ' in soft natural light') : '';
    const main = light.length ? ` in ${ox(light)}` : dir ? ` in soft light ${dir}` : base;
    const inLight = touches.length ? `${main}${/ with | casting /.test(main) ? ' and' : ' with'} ${ox(touches)}` : main;
    const tones = ids.filter((i) => TONE_LINE[i]).map((i) => TONE_LINE[i]);
    const species = a.materials.some((m) => ['oak', 'walnut'].includes(m.en));
    const lens = a.picks.filter((p) => p.cat === 'camera' && p.line).map((p) => lineOf(p, a.light)).filter(Boolean);
    const finishes = a.materials.filter((m) => !(species && m.en === 'wood')).map((m) => m.finish || (m.en === 'fabric' && a.subject.id === 'furniture' ? 'woven upholstery' : FINISH[m.en]));
    const look = ids.filter((i) => LOOK_LINE[i]).map((i) => LOOK_LINE[i])[0] || (a.picks.find((p) => p.look) || {}).look;
    const back = a.directives.filter((d) => d.element === 'background');
    const hasView = byRole(a.images, 'composition').length > 0;
    const kept = keeping(a, hasView);

    if (s === 'background') {
      const to = back.length ? ox(back.map((d) => (SCENE_LINE[d.id] ? SCENE_LINE[d.id] : d.en))) : unknown.length ? 'the one described' : 'a simple neutral background';
      return `Replace only the background of ${T} with ${to}${/shadow|transparent/.test(to) ? '' : ', matching its light direction and contact shadows'}${refs}${said}${kept}.`;
    }
    if (s === 'relight') {
      const how = inLight.replace(/^ in /, '') || (tones.length ? '' : byRole(a.images, 'style').length ? `the light in ${imgs(byRole(a.images, 'style').map((i) => i.n))}` : 'soft natural light');
      const styleOnly = /^the light in/.test(how);
      return `Relight ${T} with ${[how, ...tones].filter(Boolean).join(' and ')}${styleOnly ? '' : refs}${said}${kept}.`;
    }
    const lifelike = a.seen ? [finishes.length ? 'realistic shadows and reflections' : a.locks.lighting ? 'realistic material texture' : 'realistic materials, shadows, and reflections'] : [];
    const withs = s === 'material' ? (finishes.length ? finishes : ['realistic material texture']) : [...finishes, ...tones, ...lifelike];
    const extra = [];
    if (a.view) extra.push(`reframed as ${a.view.en}`);
    extra.push(...lens);
    back.forEach((d) => extra.push(SCENE_LINE[d.id] ? `with ${SCENE_LINE[d.id]}` : /background|backdrop/.test(d.en) ? `on ${d.en}` : `with ${d.en} visible only through the existing ${/창/.test(a.changeText) ? `windows${/정면 ?창/.test(a.changeText) ? ' at the front' : ''}` : 'openings'}`));
    edits.forEach((e) => extra.push(`with ${e.remove ? `the ${e.what} removed` : `${e.what} added`}`));
    a.parts.filter((p) => p.type === 'forbid' && !hasResidue(p.text)).forEach((p) => { const n = words(NOUNS, p.text); if (n.length) extra.push(`with no ${ox(n)} added`); });
    if (state.placeholderColors) extra.push('treating its flat model colors as placeholders');
    if (usesArtwork(a)) extra.push(`placing the supplied artwork from ${imgs(art)} on the existing ${faces}`);
    const plain = s === 'realize' && !look && !withs.length && !inLight;
    return `Photorealize ${T}${look ? ` as ${look}` : plain ? ' as a natural photograph' : ''}${withs.length ? ` with ${ox(withs)}` : ''}${inLight}${extra.length ? `, ${extra.join(', ')}` : ''}${refs}${said}${keeping(a, hasView, inLight)}.`;
  }

  /* 추천: 요청과 선택한 유형만 근거로 한다. 이미 첨부한 역할은 다시 추천하지 않는다. */
  const CLOSEUP = {
    oak: '결 방향이 보이는 오크 근접 사진', walnut: '결 방향이 보이는 월넛 근접 사진', wood: '결 방향이 보이는 목재 근접 사진', fabric: '짜임이 보이는 직물 근접 사진', metal: '반사와 마감이 보이는 금속 근접 사진',
    glass: '반사와 투명도가 보이는 유리 근접 사진', leather: '주름과 광택이 보이는 가죽 근접 사진', stone: '무늬 크기가 보이는 석재 근접 사진', concrete: '기공과 이음매가 보이는 콘크리트 근접 사진', brick: '줄눈이 보이는 벽돌 근접 사진', paper: '표면 결이 보이는 종이 근접 사진',
  };
  // 원본에서 확인한 빛의 방향과 같은 사진을 권한다.
  function lightShot(a, light) {
    const dir = a.light.side;
    const from = dir ? `${{ left: '왼쪽', right: '오른쪽' }[dir]}에서 빛이 들어오고 ` : '';
    const where = !a.seen || a.seen.object ? '실제 사진' : a.seen.view === 'outside' ? '실제 건물 사진' : '실제 실내 사진';
    return `${from}${light && light.lib && light.lib.ref ? `${light.lib.ref.shot} ` : `${light ? `${light.ko}의 ` : ''}그림자와 노출이 잘 보이는 `}${where}`;
  }
  // 어떤 조건이 비슷해야 쓸모가 있는지
  const MATCH = {
    source: '최종 결과와 카메라, 비율이 같을 것', style: '기존 캡처와 비슷한 쪽에서 빛이 들어오고 창과 실내의 밝기 차가 보일 것', material: '실제 크기를 짐작할 수 있고 빛이 비스듬히 닿은 사진',
    artwork: '한 장에 하나씩, 반듯하고 잘리지 않은 것', composition: '작업 목적과 공간 크기가 비슷할 것', display: '책의 크기와 꽂힌 방향이 비슷할 것',
  };
  function references(a, ctx) {
    const has = (r) => byRole(a.images, r).length > 0;
    const s = a.scope.id;
    const out = [];
    const add = (role, shot, controls, match = MATCH[role]) => { if (!out.some((o) => o.role === role)) out.push({ role, roleKo: ROLES[role].ko, shot, match, controls }); };
    if (!ctx.base) {
      add('source', '최종 결과와 같은 카메라와 비율로, 전체 프레임이 들어오고 주요 경계가 가려지지 않은 캡처', '구도, 형태, 배치');
      return out;
    }
    const { seen } = a;
    a.picks.filter((p) => p.ref && p.ref.role === 'artwork' && !has('artwork')).forEach((p) => add('artwork', p.ref.shot, p.ref.only, p.ref.match));
    // 인쇄면이 보이면 원본 그래픽이 먼저다. 작은 글자는 확대해도 원래 인쇄가 돌아오지 않는다.
    if (seen && seen.texts.length && s === 'realize' && !has('artwork')) add('artwork', seen.object ? '로고와 글자가 반듯하게 보이는 정면 사진이나 인쇄 원본 파일' : '화면에 보이는 간판, 표지의 인쇄 원본 파일', `글자와 로고의 모양만.${seen.smallText ? ' 작은 글자는 업스케일로 복구되지 않습니다' : ''}`);
    if (!has('artwork') && (s === 'artwork' || a.problem === 'text' || a.askedLocks.includes('text') || a.subject.id === 'package')) {
      add('artwork', '표지, 로고, 라벨의 개별 그래픽 파일. 없으면 왜곡 없는 정면 사진', '글자와 로고의 모양');
    }
    if ((a.problem === 'camera' || a.problem === 'shape') && !ctx.target) add('source', '틀어지기 전 원본. 같은 카메라와 비율의 전체 캡처', '되돌릴 구도와 형태');
    const viewRef = a.picks.find((p) => p.view && p.ref);
    if (a.view && viewRef && !has('composition')) add('composition', viewRef.ref.shot, viewRef.ref.only, viewRef.ref.match);
    if (a.view && !has('composition')) add('composition', `${a.view.ko}${(a.view.ko.charCodeAt(a.view.ko.length - 1) - 44032) % 28 ? '으로' : '로'} 찍은 사진`, '카메라 위치와 화면 구성만');
    if (a.light.ceiling && a.picks.some((p) => p.id === 'ceiling-depth' || p.id === 'reading-hero') && !has('style')) add('style', `${a.light.steps ? '천장 단차와 ' : '천장에 번지는 '}간접 반사광이 보이는 실제 실내 사진`, '천장 면의 밝기 차이와 부드러운 그림자만. 천장 모양과 조명기구는 가져오지 않음', '천장이 비슷한 비중으로 보이고, 기존 캡처와 비슷한 쪽에서 빛이 들어올 것');
    // 같은 공간의 실사 시안은 빛과 사진 분위기로만 쓴다.
    if (a.picks.some((p) => p.mood) && !has('style')) add('style', '이미 만든 실사 시안이나 비슷한 빛의 실제 매장 사진', '자연광과 사진 분위기만. 조명기구, 소품, 배치는 가져오지 않음');
    const light = a.directives.find((d) => d.element === 'lighting' && d.time) || a.directives.find((d) => d.element === 'lighting');
    if (!has('style') && (s === 'relight' || (light && s === 'realize'))) add('style', lightShot(a, light), '조명 참조 전용. 공간 배치는 가져오지 않음', light && light.lib && light.lib.ref ? light.lib.ref.match : undefined);
    const finish = a.picks.find((p) => p.cat === 'material' && p.ref);
    if (!has('material') && finish) add('material', finish.ref.shot, finish.ref.only, finish.ref.match);
    if (!has('material') && (a.materials.length || s === 'material' || a.problem === 'plastic')) {
      const first = a.materials[0];
      add('material', first ? CLOSEUP[first.en] : '반사와 표면 질감이 드러나는 근접 사진', '표면 질감과 광택만');
    }
    if (has('artwork') && !has('display') && a.subject.id === 'books') add('display', '책 여러 권이 실제로 꽂히고 겹친 진열 사진', '겹침, 기울기, 크기 비교만');
    if (s === 'realize' && !out.length && a.kind.id !== 'photo') {
      if (seen && seen.object) { if (!has('material') && seen.materials.length && a.subject.id !== 'package') add('material', `${seen.materials.slice(0, 2).map((m) => MATERIALS[m][2]).join(', ')} 부분에 쓸 실물의 결, 거칠기, 반사가 보이는 근접 사진`, '표면 질감과 광택만'); }
      else if (seen && seen.opening && !has('style')) add('style', lightShot(a), '조명 참조 전용. 공간 배치는 가져오지 않음');
    }
    return out.slice(0, 2);
  }

  const REASON = {
    realize: '원본을 첨부하고 유지할 부분을 문장으로 지정해 편집할 수 있습니다.',
    relight: '원본을 첨부한 채 조명만 바꾸도록 지시할 수 있습니다.',
    material: '원본을 첨부한 채 바꿀 재질만 문장으로 지정할 수 있습니다.',
    background: '원본을 첨부한 채 배경만 바꾸거나 투명하게 만들 수 있습니다.',
    local: '고칠 위치를 Comment로 찍고 그 부분만 설명할 수 있습니다.',
    artwork: '원본 그래픽을 함께 첨부하고 고칠 면을 Comment로 지정할 수 있습니다.',
  };
  function recommend(a) {
    const alt = a.scope.id === 'local' && !['camera', 'light', 'bright', 'fake'].includes(a.problem) ? MODELS.alternatives.fill
      : a.scope.id === 'relight' && words(DIRECTIONS, a.changeText).length ? MODELS.alternatives.relight : null;
    return { ...MODELS.chatgpt, reason: REASON[a.scope.id], alternative: alt, api: MODELS.api, usesRegion: ['local', 'artwork'].includes(a.scope.id) };
  }

  function toMarkdown(out) {
    const row = (s) => String(s).replace(/\|/g, '\\|');
    const a = out.analysis;
    return [
      '# 이미지 편집 프롬프트', '',
      '## 전문 프롬프트', '', '```text', out.prompt, '```', '', '## 빠른 한 줄', '', '```text', out.line, '```', '',
      `- 요청: ${a.request || '(비어 있음, 기본 실사화)'}`,
      `- 추천 AI: ${out.recommend.name}. ${out.recommend.reason}`, '',
      '## 첨부 순서', '', '| 번호 | 파일명 | 역할 | 메모 |', '| --- | --- | --- | --- |',
      ...out.attachments.map((i) => `| ${i.n} | ${row(i.name)} | ${i.roleKo} | ${row(i.note)} |`), '',
      ...(out.references.length ? ['## 추가하면 좋은 참고 이미지', '', ...out.references.map((r) => `- ${r.roleKo}: ${r.shot}. ${r.match}. 쓰는 곳: ${r.controls}`), ''] : []),
      ...(out.settings.length ? ['## 도구에서 설정할 항목', '', ...out.settings.map((s) => `- ${s}`), ''] : []),
      ...(out.notices.length ? ['## 확인할 점', '', ...out.notices.map((n) => `- ${n.text}`), ''] : []),
      a.seen ? `이미지에서 본 것: ${a.seen.viewKo}${a.seen.features.length ? `, ${a.seen.features.filter((f) => f.on).map((f) => f.ko).join(', ')}` : ''}. 틀릴 수 있습니다.` : '이미지를 분석하지 못해 요청과 직접 고른 옵션으로만 작성했습니다.', '',
    ].join('\n');
  }

  const api = { SURFACES, readSeen, VIEW_OPTIONS, ROLES, SCOPES, PRESETS, SUBJECTS, KINDS, ELEMENTS, FAILURES, analyze, build, buildFix, toMarkdown, clauses, ranges, ratioText };
  root.PromptEngine = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
