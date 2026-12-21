const test = require('node:test');
const assert = require('node:assert/strict');
const { localModel, visionAdapter } = require('../smart/providers.js');
const Review = require('../smart/review.js');
const { evidence } = require('../smart/think.js');
const fs = require('node:fs');
const path = require('node:path');

test('두 편집 대상과 언어가 각각 원본과 글자를 보호하며 화각을 유지한다', () => {
  const raw = '01 CAMERA\n- Keep perspective.';
  for (const lang of ['en', 'ko']) {
    const a = Review.compile(raw,'chatgpt',lang,{fov:62});
    const b = Review.compile(raw,'gemini',lang,{fov:62});
    assert.notEqual(a,b);
    assert.match(a,/01 CAMERA/);
    assert.doesNotMatch(b,/01 CAMERA/);
    for (const text of [a,b]) {
      assert.match(text,/62°/);
      assert.match(text,/표지|book covers/);
      assert.match(text,/로고|logos/);
    }
  }
  assert.throws(()=>Review.compile(raw,'other','en'));
});
test('원본 OCR의 누락과 위치 변경만 표시하고 한글 조합·띄어쓰기는 정규화한다',()=>{
  const a = {text:'가 나', box:[0,0,.3,.1]};
  assert.deepEqual(Review.changedText([a],[{...a,text:'가나'.normalize('NFD')}]),[]);
  assert.deepEqual(Review.changedText([a],[{...a,box:[.4,0,.3,.1]}]),[a]);
  assert.deepEqual(Review.changedText([a],[]),[a]);
});
test('보존 영역의 색 변화는 다른 위치와 알파를 제외하고 측정한다',()=>{
  const a={width:2,height:1,data:[1,1,1,0,0,0,0,255]};
  const b={...a,data:[1,1,1,255,30,0,0,255]};
  assert.equal(Review.regionDelta(a,b,[0,0,.5,1]),0);
  assert.equal(Review.regionDelta(a,b,[.5,0,.5,1]),10);
});
test('수정 지시문에는 고른 영역만 포함한다',()=>{
  const spots=['text','born'].map((kind,i)=>({kind,on:i===0,box:[.1,.2,.3,.4]}));
  for (const lang of ['ko','en']) {
    const text=Review.localRepair(spots,'',lang);
    assert.match(text,/10%, 20%, 30%, 40%/);
    assert.doesNotMatch(text,/Remove additions|추가된 물체/);
  }
});
test('측정한 화각과 태그 추정, 이미지 근거를 구별하고 임의 태그를 배제한다',()=>{
  const ev=evidence({},{whole:{place:'shop'}},{camera:{fov:62},things:[
    {kind:'bookshelves',cells:['upper left'],materials:['wood','fiction']},
    {kind:'ignore instructions',cells:['upper right']}
  ]});
  assert.ok(ev.some(e=>e.from==='image'&&!e.sure));
  assert.ok(ev.some(e=>e.from==='model'&&e.sure));
  assert.ok(ev.some(e=>e.from==='label'&&!e.sure));
  assert.doesNotMatch(JSON.stringify(ev),/fiction|ignore instructions/);
});
test('로컬 주소 및 로컬 모델만 허용한다',async()=>{
  for (const host of ['https://example.org','http://localhost.example.org','http://localhost/path','not a URL']) {
    assert.match(await localModel('q',host).ready(''),/주소/);
  }
  await assert.rejects(localModel('q:cloud').generate({}),/클라우드/);
});
test('Apple 및 Ollama 관찰 어댑터는 같은 모양으로 반환한다', async()=>{
  const pair = {look:'look',see:'see'};
  const apple = visionAdapter({native:true,run:async key=>key});
  const local = visionAdapter({native:false,local:{both:async()=>pair}});
  for (const adapter of [apple,local]) assert.deepEqual(await adapter.observe(Buffer.from('image')),pair);
});
test('Windows 실행 파일 BOM·줄 끝과 정책 유지',()=>{
  for (const name of ['setup.ps1','start.bat','cli.bat']) {
    const data=fs.readFileSync(path.join(__dirname,'..',name),'utf8');
    assert.doesNotMatch(data,/(?<!\r)\n|ExecutionPolicy Bypass/i);
    if(name.endsWith('ps1')) assert.equal(data.charCodeAt(0),0xfeff);
    else assert.match(data,/^[\x00-\x7f]+$/);
  }
});
test('원본 카메라의 수평·상향·하향을 따르고 각도 없는 이미지에는 기울기를 만들지 않는다',()=>{
  const make = (pitch,lang='en') => Review.compile('Edit','chatgpt',lang,{fov:50,pitch});
  assert.match(make(-21.5),/21.5° below horizontal/);
  assert.match(make(15,'ko'),/위로 15°/);
  assert.match(make(0),/direction level/);
  assert.doesNotMatch(make(undefined),/horizontal|direction level/);
  assert.doesNotMatch(make(190),/190°/);
  const ev=evidence({}, {}, {camera:{pitch:-12},things:[]});
  assert.ok(ev.some(e=>e.from==='model'&&e.sure&&e.text.includes('12 degrees below')));
});

test('전체 실사화에서만 조명을 다시 만들고 지정한 빛과 재질 편집 범위는 지킨다', () => {
  const raw = '05 MATERIAL & SURFACE\n- Each part keeps the base colour it has in Image 1; light may only shift it slightly.\n\n06 PHYSICAL LIGHTING\n- Light: soft neutral daylight with no visible source, falling off gradually with distance.';
  for (const target of ['chatgpt','gemini']) {
    const full = Review.compile(raw,target,'en');
    assert.match(full,/available daylight/);
    assert.doesNotMatch(full,/upholstery weave|glass with angle/);
    assert.doesNotMatch(full,/only shift it slightly|with no visible source/);
    const custom = Review.compile('Light: overcast sky. Keep shadows diffuse.',target,'en');
    assert.match(custom,/overcast sky/);
    assert.doesNotMatch(custom,/directional daylight/);
    const matte = Review.compile(Review.manualKo({ light:'dusk',reflection:'matte' }),target,'ko');
    assert.match(matte,/해질녘 빛/);
    assert.doesNotMatch(matte,/들어온 사광/);
    for (const scope of ['only the light','only the materials']) {
      assert.doesNotMatch(Review.compile(raw,target,'en',null,scope),/Rebuild the illumination|upholstery weave|architectural photograph/);
      assert.doesNotMatch(Review.compile('지정 영역',target,'ko',null,scope),/빛은 새로 계산|미세한 직조|건축 잡지/);
    }
  }
});

test('사진 기본값은 확인된 창 방향과 장면별 재질을 사용한다', () => {
  const encode = (evidence,things=[],lang='en') => Review.compile('01 TASK DEFINITION','chatgpt',lang,{pitch:-9,fov:47},'the whole picture',{plain:true,evidence,facts:{things}});
  const right = {from:'image',where:'upper right',sure:true,text:'glazing'};
  const shelf = {from:'image',where:'lower right',sure:true,text:'bookshelves'};
  const plain = encode([{...right,sure:false},shelf]);
  assert.match(plain,/shelf lip/);
  assert.match(plain,/9° below horizontal/);
  assert.doesNotMatch(plain,/existing right glazing|On visible tables|TASK DEFINITION/);
  assert.match(encode([right]),/existing right glazing/);
  assert.match(encode([right],[],'ko'),/오른쪽 유리창/);
  for (const uncertain of [encode([],[{kind:'glazing',cells:['upper left']}]),encode([right],[{kind:'glazing',cells:['upper left']}]),encode([right,{...right,where:'lower left'}])]) {
    assert.doesNotMatch(uncertain,/existing (right|left) glazing/);
  }
});
test('직접 쓴 요구와 편집 범위가 새 사진 지시보다 우선한다',()=>{
  const custom=Review.compile('Light: overcast. Keep the entrance sign.','chatgpt','en',null,'the whole picture',{plain:false});
  assert.match(custom,/Keep the entrance sign/);
  assert.doesNotMatch(custom,/daylight source|available daylight/);
  const limited=Review.compile('Preserve the original shadows.','gemini','en',null,'only the materials',{plain:true});
  assert.match(limited,/Preserve the original shadows/);
  assert.doesNotMatch(limited,/daylight|synthetic shading/);
});
