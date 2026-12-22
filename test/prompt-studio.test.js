const test=require('node:test');
const assert=require('node:assert/strict');
const api=Promise.all([import('../smart/prompt/compiler.mjs'),import('../smart/prompt/review.mjs')]).then(([a,b])=>({...a,...b}));
const original={name:'library.png',role:'원본',kind:'image',width:1920,height:1080,gray:[60,120],mean:[90,90,90],lum:90,summary:'1920×1080',hash:'original'};
const result={...original,name:'output.png',hash:'actual',lum:130};
const input={request:'도서관 사진을 실사화해줘. 구도 유지, 가능하면 부드러운 빛, 사람 추가 금지',files:[original],version:'test-1'};
const samples={architecture:'도서관 실사화',edit:'사진 배경을 편집해줘',product:'제품 광고 컷',portrait:'캐릭터 초상',video:'제품 영상 5초 16:9',
  motion:'모션그래픽 타이틀',carousel:'캐러셀 디자인 6장',ux:'UI 디자인',web:'웹 개발 버그',game:'3D 게임',research:'자료 분석',marketing:'사업 전략',cloud:'클라우드 이전'};
for(const [id,request] of Object.entries(samples))test('작업 분야 · '+id,async()=>{
  const {compile}=await api;
  const r=await compile({request});
  assert.equal(r.domain,id);
  assert.equal(r.status,'CANDIDATE');
  assert.ok(r.check && r.summary && r.prompt.includes('[필수 · MUST]') && r.groups.must.length);
  assert.doesNotMatch(r.prompt,/--ar|cfg_scale|--seed|negative_prompt|temperature|num_ctx/);
  if(id==='video') assert.deepEqual(r.settings,['5초','16:9']);
  if(id==='web') assert.doesNotMatch(r.prompt,/피사체|카메라|소실점/);
});
test('우선순위, 중복, 사용자 수치, 금지 조건을 보존한다',async()=>{
  const {compile,parse}=await api;
  const parsed=parse('MUST: 표지 보존\nMUST: 표지 보존\nSHOULD: 자연광\nMUST NOT: 글자 생성');
  assert.deepEqual(parsed,{must:['표지 보존'],should:['자연광'],avoid:['글자 생성']});
  assert.equal(parse('카메라 바꾸지 마').avoid.length,1);
  const r=await compile(input);
  assert.ok(r.groups.avoid.includes('사람 추가')&&r.groups.should.includes('부드러운 빛'));
  assert.ok(!r.prompt.includes('50%'));
  const gemini=await compile({...input,target:'gemini'});
  assert.notEqual(gemini.prompt,r.prompt);
  assert.doesNotMatch((await compile({request:'고품질 제품 사진'})).prompt,/고품질/);
});
test('빈 값, 영역 충돌, 불가능한 설정과 잘못된 모듈 경로를 차단한다',async()=>{
  const {compile}=await api;
  for(const request of ['','  ','?','a'.repeat(4001),'배경 유지, 배경 변경','MUST: 로고 추가\nMUST NOT: 로고 추가','원본 보존','0초 영상','영상 0:9','제품 --ar 2:3','사진 100% 일치 보장'])
    await assert.rejects(compile({request}),undefined,request);
  await assert.rejects(compile({request:'구성',domain:'../malicious'}));
  await assert.rejects(compile({request:'웹 개발',target:'images'}));
  assert.equal((await compile({request:'구도는 그대로 두고 배경만 바꿔'})).domain,'edit');
});
test('실제 파일과 사용자 검토가 있어야 판정한다. 수정은 새 후보이며 원문을 유지한다',async()=>{
  const {compile,evaluate,patch,compare,measure,valid}=await api;
  const a=await compile(input);
  const opts={confirmed:true,status:'FAIL',notes:'책 표지 글자 왜곡',target:a.target,version:a.version};
  assert.throws(()=>evaluate(a,null,opts));
  assert.throws(()=>evaluate(a,result,{...opts,confirmed:false}));
  assert.throws(()=>evaluate(a,result,{...opts,version:'new'}));
  assert.throws(()=>evaluate(a,{...result,kind:'text'},opts));
  assert.ok(measure(a,result).suspect.includes('조명'));
  const fail=evaluate(a,result,opts), b=patch(fail);
  assert.equal(b.status,'CANDIDATE');assert.ok(b.prompt.startsWith(a.prompt));
  assert.equal(b.parent,fail.id);assert.equal(b.evaluation,null);
  assert.deepEqual(compare(fail,b).removed,[]);
  assert.throws(()=>patch(b));
  assert.deepEqual((await compile(input,[fail])).past,['가독성']);
  for(const change of [{version:''},{target:'gemini'},{version:'test-2'},{environment:'다른 환경'},{files:[{...original,hash:'changed'}]}])
    assert.deepEqual((await compile({...input,...change},[fail])).past,[]);
  const pass=evaluate(b,{...result,hash:'result-b'},{...opts,status:'PASS',notes:'직접 대조함'});
  assert.match(compare(fail,pass).verdict,/FAIL.*PASS/);
  assert.throws(()=>compare(fail,{...pass,inputKey:'other'}));
  assert.match(compare(fail,{...pass,version:'v2'}).verdict,/재평가/);
  assert.equal(valid({...fail,engine:'old'},a.target,a.version),false);
});
test('글과 영상의 측정값은 확인 후보로만 반환하고 모든 실패 유형을 구분한다',async()=>{
  const {compile,measure,classify}=await api;
  assert.equal(classify('카메라 구조 객체 질감 색상 조명 스타일 가독성 출처 버그').length,10);
  const v=await compile({request:'영상 8초 9:16'});
  const m=measure(v,{kind:'video',duration:5,width:960,height:540,hash:'v'});
  assert.deepEqual(m.suspect,['기술 제약','구도']);assert.equal(v.status,'CANDIDATE');
  const t=await compile({request:'자료 분석',files:[{...original,kind:'text',numbers:['2']}]});
  assert.deepEqual(measure(t,{kind:'text',numbers:['3'],hash:'x'}).suspect,['사실 오류']);
});
test('이전 프롬프트와 불만을 함께 입력하면 전체 원문과 국소 수정만 남긴다',async()=>{
  const {compile}=await api;
  const previous='Edit the same room.\nPreserve printed surfaces.';
  const r=await compile({...input,previous,complaint:'표지 글자와 바닥 색상이 변했다'});
  assert.ok(r.prompt.startsWith(previous+'\n\n[부분 수정'));
  assert.match(r.prompt,/철자/);
  assert.match(r.prompt,/채도/);
  assert.doesNotMatch(r.prompt,/피사체와 배경/);
  assert.equal(r.status,'CANDIDATE');
});
