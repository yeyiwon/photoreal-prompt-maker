const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

process.env.PHOTOREAL_MEMORY = 'low';
const { memoryProfile } = require('../smart/providers.js');
let server, app, eye, think, base;
let version = 1;
let writer = false, broken = false;
const calls = [];
let polls = 0, delayed = false, psError = false;
function response(q) {
  const props = q.format.properties;
  if (props.visible) return props.place ? pass('left',['chairs','sofas']) : pass('right',['chairs']);
  if (props.items) return {
    items: [], relation: {things:'chairs', relation:'standing alone', anchor:'x'},
    materials:['wood'], glazing:'none', shelves:{holds:'no shelves', gaps:'no'},
    seating:'no seating', ceiling:{visible:'no ceiling',shape:'no ceiling'}, subject:'room',
  };
  if (props.kind) return {kind:'computer 3D model without realistic light',view:'perspective view inside a room'};
  if (props.parts) return {parts:[],bare:'none'};
  if (props.water) return {view:'inside a room with the camera standing in it',water:false};
  if (props.texts) return {texts:[{text:'LIBRARY',large:true}]};
  if (props.place) return {place:'library',layout:'books'};
  if (props.scene_ko) {
    const item = {what_ko:'책장',why_ko:'확인',en:'Keep the shelving.',evidence:['E1']};
    return {scene_ko:'도서관',strategy_ko:'빛',scene_en:'A library.',structure:[item],
      things:[item],surfaces:[item],light:[item],risks:[item],unsure:[]};
  }
  throw Error('unknown schema');
}
const img = Buffer.alloc(180, 3).toString('base64');
const frame = { quick:true, w: 1920, h: 1080, cuts: [img, img], request: '', facts: { camera: { fov: 46, pitch: -7 }, things: [] } };
const pass = (side, visible) => ({ visible, glazing: side, materials: ['wood'], view: 'inside', place: 'a reading room', camera: 'level', layout: 'chairs', light: 'daylight' });
const listen = s => new Promise(resolve => s.listen(0, '127.0.0.1', resolve));

test.before(async () => {
  server = http.createServer(async (req, res) => {
    if (req.url === '/api/tags') return res.end(JSON.stringify({models: [eye.MODEL, ...(writer ? [think.MODEL] : [])].map(name => ({ name, digest: name === think.MODEL ? name + version : name }))}));
    if (req.url === '/api/ps') {
      if (psError) { res.writeHead(503); return res.end('{}'); }
      polls++;
      const models = delayed && polls === 1 ? [{name:eye.MODEL}] : [];
      return res.end(JSON.stringify({models}));
    }
    let body = '';
    for await (const chunk of req) body += chunk;
    const q = JSON.parse(body);
    calls.push(q);
    if (req.url === '/api/generate') return res.end('{}');
    if (broken) { res.writeHead(500); return res.end('{"error":"model crashed"}'); }
    const content = response(q);
    res.end(JSON.stringify({model:q.model, done:true,total_duration:1e9, message:{content:JSON.stringify(content)}}));
  });
  await listen(server);
  process.env.OLLAMA_URL = 'http://127.0.0.1:' + server.address().port;
  app = require('../smart/server.js');
  eye = require('../smart/eye.js');
  think = require('../smart/think.js');
  app.use(true);
  await listen(app.server);
  base = 'http://127.0.0.1:' + app.server.address().port;
});
test.after(() => { for (const s of [app.server, server]) { s.close(); s.closeAllConnections(); } });
const post = body => fetch(base + '/think', {method:'POST', body:JSON.stringify(body)});
const messages = async r => (await r.text()).trim().split('\n').map(line => JSON.parse(line));

test('16GiB 이하와 강제 모드를 구분하며 32GiB 기본 경로는 유지한다', async () => {
  for (const n of [8, 15.7, 16, 18]) assert.equal(memoryProfile(n*2**30, 'auto'), 'low');
  assert.equal(memoryProfile(32*2**30, 'auto'), 'normal');
  assert.equal(memoryProfile(16*2**30, 'normal'), 'normal');
  assert.equal((await (await fetch(base + '/memory')).json()).lowMemory, true);
  const state = await (await fetch(base + '/ready')).json();
  assert.equal(state.quick, true);
  assert.ok(state.mind);
});
test('글쓰기 모델 없이 원본과 반전본 두 번만 분석하고 해제한다. 재사용 시 모델 호출이 없다', async () => {
  calls.length = 0;
  const rows = await messages(await post(frame));
  const result = rows.at(-1).data;
  assert.equal(rows.at(-1).type, 'done');
  assert.equal(result.quick, true);
  assert.match(result.prompt, /46°/);
  assert.match(result.prompt, /7° below horizontal/);
  assert.match(result.prompt, /left glazing/);
  assert.ok(result.evidence.some(x => x.sure && x.text === 'chairs'));
  assert.ok(!result.evidence.some(x => x.sure && x.text === 'sofas'));
  assert.deepEqual(calls.map(q => q.keep_alive), ['15s','15s',0]);
  assert.ok(calls.every(q => q.model === eye.MODEL));
  assert.equal(calls[0].options.num_ctx,undefined);
  const seen = rows.find(r => r.type === 'seen').data;
  for (const input of [frame,{...frame,seen,cuts:undefined}])
    assert.equal((await messages(await post(input))).at(-1).data.prompt, result.prompt);
  assert.equal(calls.length,3);
  for (const change of [{request:'조명만'}, {detailed:true}, {said:{}}])
    assert.equal((await post({...frame,...change})).status,503);
});
test('좌우가 맞지 않으면 창 방향을 확정하지 않는다', () => {
  const a = pass('left', []);
  const ev = think.evidence({}, {quick:[a,a]});
  assert.ok(!ev.some(e => e.sure && e.text === 'glazing'));
});
test('분석 실패 때도 이미지 모델을 내리고 캐시에 실패를 남기지 않는다', async () => {
  const input = {...frame,cuts:[img.slice(4),img]};
  calls.length = 0;
  broken = true;
  try { assert.equal((await messages(await post(input))).at(-1).type, 'error'); }
  finally { broken = false; }
  assert.deepEqual(calls.map(q => q.keep_alive),['15s',0]);
  assert.equal((await messages(await post(input))).at(-1).type,'done');
});
test('사용자 지시는 글쓰기 경로로 전달하고 분석 캐시를 정밀 모드에 섞지 않는다', async () => {
  const original = think.make;
  writer = true;
  calls.length = 0;
  think.make = async input => {
    assert.equal(calls.at(-1).keep_alive, 0);
    return { prompt:input.request, sawQuick:!!input.see.quick };
  };
  try {
    const rows = await messages(await post({...frame,request:'조명만',cuts:[img.slice(8),img]}));
    assert.deepEqual(rows.at(-1).data, {prompt:'조명만',sawQuick:true});
    const detailed = await messages(await post({...frame,detailed:true,image:img}));
    assert.equal(detailed.at(-1).type,'error');
  } finally { think.make = original; writer = false; }
});

test('16GB에서도 기본 정밀 19회와 글쓰기 문맥 16384를 유지하고 모델 종료를 기다린다', async () => {
  writer = true;
  delayed = true;
  polls = 0;
  calls.length = 0;
  const cuts = Array.from({length:14}, (_,i) => Buffer.alloc(151,i).toString('base64'));
  const full = {w:1920, h:1080, cuts, facts:frame.facts};
  try {
    const rows = await messages(await post(full));
    assert.equal(rows.at(-1).type,'done',JSON.stringify(rows.at(-1).data).slice(0,180));
    const seen = rows.find(x => x.type === 'seen').data;
    assert.equal(seen.see.areas.length,6);
    assert.equal(seen.see.again.length,6);
    assert.equal(seen.see.texts[0].text,'LIBRARY');
    assert.equal(seen.see.quick,undefined);
    assert.equal(calls.length,22);
    const visual = calls.slice(0,19);
    assert.deepEqual(visual.map(q => q.messages[1].images[0]),
      [0,0,7,0,0,0,7,1,2,3,4,5,6,8,9,10,11,12,13].map(i=>cuts[i]));
    for (const q of visual) {
      assert.equal(q.model, eye.MODEL);
      assert.deepEqual(q.options,{ temperature:0, seed:7, num_predict:1500 });
    }
    assert.equal(calls[19].keep_alive,0);
    assert.equal(calls[20].model,think.MODEL);
    assert.equal(calls[20].options.num_ctx,16384);
    assert.equal(calls[20].options.num_predict,4000);
    assert.equal(calls[21].keep_alive,0);
    assert.equal(polls,3);
    const cached = await messages(await post({...full, seen, cuts:undefined}));
    assert.equal(cached.at(-1).data.prompt,rows.at(-1).data.prompt);
    assert.equal(cached.at(-1).data.reused,true);
    assert.equal(calls.length,22);
    const moved = await messages(await post({...full, seen, cuts:undefined, facts:{camera:{pitch:-1}}}));
    assert.equal(moved.at(-1).type,'done');
    assert.equal(moved.at(-1).data.reused,undefined);
    assert.equal(calls.length,24);
    version++;
    const revised = await messages(await post({...full, seen, cuts:undefined}));
    assert.equal(revised.at(-1).type,'done');
    assert.equal(revised.at(-1).data.reused,undefined);
    assert.equal(calls.length,26);
    const different = await messages(await post({...full, seen:{...seen, imageKey:'different'}, cuts:undefined}));
    assert.equal(different.at(-1).data.reused,undefined);
    assert.equal(calls.length,28);
    const stale = await messages(await post({...full, seen:{...seen, visionId:'old'}, cuts:undefined}));
    assert.equal(stale.at(-1).type,'error');
    assert.equal(calls.length,28);
  } finally { writer = delayed = false; }
});

test('해제 확인 실패 시 글쓰기 모델을 추가로 띄우지 않고 다음 요청에서 복구한다', async () => {
  writer = true;
  psError = true;
  calls.length = 0;
  const data = {...frame,request:'확인',cuts:[img.slice(12),img]};
  try {
    const rows = await messages(await post(data));
    assert.match(rows.at(-1).data,/해제/);
    assert.ok(calls.every(q => q.model === eye.MODEL));
  } finally { writer = psError = false; }
  assert.equal((await messages(await post(frame))).at(-1).type,'done');
});

test('완료된 동일 입력만 4개까지 재사용하고 새 요청, 오류, 미해결 조건은 재추론한다', async () => {
  const original = think.make;
  writer = true;
  let runs = 0;
  think.make = async ({request}) => {
    runs++;
    if (request === '실패') throw Error('오류');
    return {
      prompt: request,
      plan: {conflicts: request === '충돌' ? ['미정'] : []},
      left: request === '경고' ? ['보존 확인'] : [],
      wishes: [{done:request !== '누락'}],
    };
  };
  try {
    const seen = {visionId:eye.MODEL, imageKey:'cache-test',look:{},see:{}};
    const run = async request => (await messages(await post({w:640,h:480,seen,request}))).at(-1);
    for (const request of ['실패','충돌','경고','누락']) {
      for (let i=0; i<2; i++) {
        const result = await run(request);
        assert.equal(result.type,request==='실패' ? 'error' : 'done');
        assert.equal(result.data.reused,undefined);
      }
    }
    assert.equal(runs,8);
    for(const request of ['새벽','아침','낮','저녁','밤']) {
      assert.equal((await run(request)).data.prompt,request);
      assert.equal((await run(request)).data.reused,true);
    }
    assert.equal(runs,13);
    assert.equal((await run('새벽')).data.reused,undefined);
    assert.equal(runs,14);
  } finally { think.make = original; writer = false; }
});
