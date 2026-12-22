import {domains,targets,route,compile,issues,classify,valid} from './compiler.mjs';
import {inspect,measure,evaluate,patch,compare} from './review.mjs';

const $=id=>document.getElementById(id);
const text=(id,value)=>{$(id).textContent=value;};
function message(value='',error=false) {
  text('status',value); $('status').classList.toggle('error',error);
}
const handle=fn=>async event=>{
  const control=event?.currentTarget;
  if(control?.tagName==='BUTTON') control.disabled=true;
  try { await fn(event); }
  catch(e) {message(e.message||'작업에 실패했습니다. 파일과 저장 공간을 확인하세요.',true);}
  finally {if(control?.tagName==='BUTTON') control.disabled=control.id==='save' && value('prompt')===current?.prompt;}
};
function button(title,fn){
  const el=document.createElement('button');el.textContent=title;el.onclick=handle(fn);return el;
}
const value=id=>$(id).value.trim();
const field=(id,v)=>{$(id).value=v??'';};
for(const [id,name] of Object.entries(domains)) $('domain').add(new Option(name,id));
for(const [id,[name]] of Object.entries(targets)) $('target').add(new Option(name,id));
for(const name of Object.keys(issues)){
  const box=document.createElement('input');box.type='checkbox';box.value=name;
  const label=document.createElement('label');label.append(box,name);$('tags').append(label);
}
const tags=()=>Array.from($('tags').querySelectorAll('input'));
let records=[], current, output, thumb, files=[], generation=0, scan=0, reviewGeneration=0;
const urls=[];
const db=new Promise((resolve,reject)=>{
  const r=indexedDB.open('prompt-studio-v1',1);
  r.onupgradeneeded=()=>r.result.createObjectStore('records',{keyPath:'id'});
  r.onerror=()=>reject(Error('브라우저의 로컬 저장소를 열 수 없습니다.'));
  r.onsuccess=()=>resolve(r.result);
});
async function store(action) {
  const tx=(await db).transaction('records','readwrite');
  const result=action(tx.objectStore('records'));
  return new Promise((ok,no)=>{
    tx.oncomplete=()=>ok(result.result);
    tx.onabort=()=>no(Error('작업을 저장하지 못했습니다. 브라우저 저장 공간을 확인하세요.'));
  });
}
async function reload(){records=(await store(s=>s.getAll())).sort((a,b)=>b.created-a.created);}
async function save(...list){
  await store(s=>list.map(r=>s.put(r)).at(-1));await reload();
}
const rawFiles=()=>[...$('original').files,...$('refs').files];
function sync(){
  const d=value('domain')==='auto'?route(value('request'),files):value('domain');
  text('route',value('request')||files.length?'분야 · '+domains[d]:'분야 자동 선택');
}
function changed(){
  generation++;
  sync();
  $('insight').hidden=true;
  if(current){
    $('review').hidden=true;$('save').disabled=true;$('repair').hidden=true;
    text('badge','입력 변경 · 새 후보 필요');
    message('왼쪽 입력이 바뀌었습니다. 표시 중인 글은 이전 버전입니다. 새로 만들어 주세요.');
  }
}
for(const id of ['request','domain','target','version','env','previous','complaint']) $(id).oninput=changed;
function fileSummary(){
  if(thumb) URL.revokeObjectURL(thumb);
  text('assets',files.map(f=>f.role+' · '+f.name+' · '+f.summary).join('\n'));
  if(files[0]?.kind==='image' && $('original').files.length){
    const img=document.createElement('img');img.alt='작업 원본 미리보기';
    thumb=URL.createObjectURL($('original').files[0]);img.src=thumb;$('assets').prepend(img);
  }
  sync();
}
async function readFiles(){
  const number=++scan;
  changed();files=[];fileSummary();
  const incoming=rawFiles();
  if($('refs').files.length>4) throw Error('한 번에 원본 한 개와 레퍼런스 네 개까지 선택하세요.');
  const items=[];
  for(const f of incoming){
    const item=await inspect(f,f===$('original').files[0]?'원본':'참조');
    if(number!==scan)return;
    delete item.excerpt;items.push(item);
  }
  files=items;fileSummary();
}
$('original').onchange=$('refs').onchange=handle(readFiles);
function clearPreviews(){
  for (const url of urls.splice(0)) URL.revokeObjectURL(url);
  $('previews').replaceChildren();
}
function preview(file,title){
  if(!file || !/^(image\/(png|jpeg|webp)|video\/)/.test(file.type))return;
  const el=document.createElement(file.type.startsWith('video')?'video':'img');
  const url=URL.createObjectURL(file);urls.push(url);
  el.src=url;el.alt=title;if(el.tagName==='VIDEO')el.controls=true;
  const wrap=document.createElement('div');wrap.append(title,el);$('previews').append(wrap);
}
function resetReview(){
  reviewGeneration++;output=null;clearPreviews();field('result','');field('notes','');
  $('confirmed').checked=false;
  $('grading').hidden=true;
  text('findings','');
  for(const b of tags()){b.checked=false;delete b.dataset.manual;}
}
let displayGeneration;
function display(r,restore=false){
  if(restore){
    generation++;scan++;field('original','');field('refs','');$('insight').hidden=true;
    files=r.files;field('request',r.request);field('env',r.environment);
    field('domain',r.domain);field('target',r.target);field('version',r.version);
    field('previous',r.previous);field('complaint',r.complaint);fileSummary();
  }
  current=r;displayGeneration=generation;
  resetReview();$('empty').hidden=true;$('draft').hidden=false;
  text('badge',r.status);text('meta',domains[r.domain]+'  /  '+targets[r.target][0]+' · '+(r.version||'버전 미지정'));
  text('intent',r.summary);field('prompt',r.prompt);$('save').disabled=true;
  const notes=[];
  if(r.settings.length)notes.push('요청에서 읽은 후보 · '+r.settings.join(', ')+' · 지원 여부는 실행 환경에서 확인');
  if(r.past.length)notes.push('같은 입력의 이전 실패 반영 · '+r.past.join(', '));
  if(r.files.length)notes.push('자료의 실제 내용은 대상 모델에 별도로 첨부하세요.');
  text('context',notes.join('\n'));text('check',r.check);
  const parent=records.find(x=>x.id===r.parent);
  $('diff').hidden=!r.previous;
  $('parent').hidden=!parent;
  if(r.previous) {
    const delta=compare(parent||{...r,prompt:r.previous,evaluation:null},r);
    text('changes',[...delta.removed.map(s=>'− '+s),...delta.added.map(s=>'+ '+s)].join('\n')||'변경된 문장이 없습니다.');
    text('verdict',delta.verdict);
    $('parent').onclick=()=>{if(parent)display(parent,true);};
  }
  const ev=r.evaluation;
  $('review').hidden=!!ev;
  text('evaluated',ev?[ev.review+' · '+ev.status+' · '+ev.resultName,ev.summary,...ev.findings,ev.categories.join(' · '),ev.notes,
    !valid(r,r.target,r.version)?'버전 미확인 또는 엔진 변경 · 재평가 필요':''].filter(Boolean).join('\n'):'');
  $('repair').hidden=ev?.status!=='FAIL';
  if(ev?.status==='FAIL'){
    const lines=r.prompt.split('\n');
    const causes=ev.categories.map(k=>{
      const i=lines.findIndex(s=>!s.startsWith('[')&&issues[k][0].test(s));
      return k+' · '+(i<0?'직접 연결할 지시 없음':(i+1)+'행 확인 — '+lines[i]);
    });
    text('cause','원인 후보 · 실제 설정도 확인하세요\n'+causes.join('\n')+(r.settings.length?'\n설정 후보 · '+r.settings.join(', '):''));
    field('fix',ev.categories.map(k=>issues[k][1]).filter(s=>!r.prompt.includes(s)).join('\n'));
  }
}
$('make').onclick=handle(async()=>{
  const epoch=generation;
  if(files.length && !rawFiles().length) throw Error('기록에는 파일 요약만 남습니다. 다시 만들려면 자료를 다시 선택하세요.');
  if(rawFiles().length && rawFiles().length!==files.length) throw Error('선택한 자료의 확인이 끝나지 않았습니다.');
  const r=await compile({request:value('request'),domain:value('domain'),target:value('target'),
    version:value('version'),environment:value('env'),previous:value('previous'),complaint:value('complaint'),files},records);
  if(epoch!==generation)return;
  let parent=records.find(a=>a.prompt===r.previous&&a.inputKey===r.inputKey&&a.domain===r.domain&&a.target===r.target&&a.version===r.version);
  const extra=[];
  if(r.previous && !parent){
    parent={...r,prompt:r.previous,previous:'',id:crypto.randomUUID(),created:r.created-1,past:[],summary:'기존안 · '+r.request};
    extra.push(parent);
  }
  if(parent)r.parent=parent.id;
  await save(...extra,r);
  if(epoch!==generation)return;
  display(r);message('후보를 저장했습니다. 실제 실행 결과를 확인한 뒤 평가하세요.');
  if(matchMedia('(max-width:810px)').matches)$('workspace').scrollIntoView();
});
$('prompt').oninput=()=>{
  const edited=value('prompt')!==current.prompt;
  $('save').disabled=!edited || generation!==displayGeneration;
  $('review').hidden=edited||!!current.evaluation||generation!==displayGeneration;
  $('repair').hidden=edited||current.status!=='FAIL'||generation!==displayGeneration;
  text('badge',edited?'저장 전 · CANDIDATE':current.status);
};
$('save').onclick=handle(async()=>{
  if(!value('prompt')||displayGeneration!==generation)throw Error('입력과 프롬프트를 확인하세요.');
  const r={...current,id:crypto.randomUUID(),created:Date.now(),previous:current.prompt,parent:current.id,
    prompt:value('prompt'),status:'CANDIDATE',evaluation:null};
  await save(r);display(r);message('수정본을 새 후보로 저장했습니다.');
});
$('copy').onclick=handle(async()=>{
  try{await navigator.clipboard.writeText(value('prompt'));message('프롬프트를 복사했습니다.');}
  catch{$('prompt').select();message('글을 선택했습니다. Ctrl+C 또는 ⌘C로 복사하세요.');}
});
$('result').onchange=handle(async()=>{
  const file=$('result').files[0];resetReview();if(!file)return;
  const n=reviewGeneration;
  const result=await inspect(file,'결과');
  if(n!==reviewGeneration || generation!==displayGeneration)return;
  const {findings,suspect}=measure(current,result);
  output=result;preview($('original').files[0],'원본');preview(file,'결과');
  text('findings',[result.name+' · '+result.summary,...findings,suspect.length?'확인 후보 · '+suspect.join(', '):'',
    '측정만으로 통과를 결정하지 않습니다.'].filter(Boolean).join('\n'));
  $('grading').hidden=false;
});
$('notes').oninput=()=>{
  const categories=classify(value('notes'));
  for(const t of tags()) if(!t.dataset.manual)t.checked=categories.includes(t.value);
};
for(const t of tags())t.onchange=()=>{t.dataset.manual='yes';};
async function grade(status){
  if(generation!==displayGeneration || current.prompt!==value('prompt'))throw Error('변경한 내용을 새 후보로 저장하세요.');
  const r=evaluate(current,output,{confirmed:$('confirmed').checked,status,notes:value('notes'),
    categories:tags().filter(t=>t.checked).map(t=>t.value),target:current.target,version:current.version});
  await save(r);display(r);message('실제 결과 검토를 기록했습니다.');
}
$('pass').onclick=handle(()=>grade('PASS'));$('fail').onclick=handle(()=>grade('FAIL'));
$('patch').onclick=handle(async()=>{
  if(generation!==displayGeneration)throw Error('새 후보를 먼저 저장하세요.');
  const r=patch(current,value('fix'));await save(r);display(r);$('diff').open=true;
  message('원래 지시를 보존하고 수정한 부분을 덧붙였습니다. 새 결과가 필요합니다.');
});
async function history(){
  await reload();$('records').replaceChildren();
  if(!records.length)text('records','저장된 작업이 없습니다.');
  for(const r of records){
    const row=document.createElement('div');
    const target=value('target')==='auto'?r.target:value('target');
    const label=r.status+' · '+targets[r.target][0]+' '+(r.version||'버전 미지정')+
      (r.evaluation&&!valid(r,target,value('version'))?' · 재평가 필요':'')+'\n'+r.summary.slice(0,85)+'\n'+new Date(r.created).toLocaleString('ko-KR');
    row.append(button(label,()=>{display(r,true);$('library').close();message('저장된 요약을 열었습니다. 원본 파일은 별도로 보관하지 않습니다.');}),
      button('삭제',async()=>{
        if(!confirm('이 버전의 기록을 삭제할까요?'))return;
        await store(s=>s.delete(r.id));if(current?.id===r.id){current=null;$('draft').hidden=true;$('empty').hidden=false;resetReview();}
        await history();
      }));$('records').append(row);
  }
  if(!$('library').open)$('library').showModal();
}
$('history').onclick=handle(history);$('close').onclick=()=>$('library').close();
$('ask').onclick=handle(async()=>{
  const request=value('request'),epoch=generation;
  if(!request)throw Error('먼저 요청을 적어 주세요.');
  message('이 컴퓨터에서 의도를 정리하고 있습니다. 기본 제작은 기다리지 않고 사용할 수 있습니다.');
  const body={request};
  const f=$('original').files[0];
  if(f && files[0]?.kind==='image'){
    const ready=await (await fetch('/ready')).json();
    if(ready.cut && !ready.eye){
      const b=await createImageBitmap(f),c=document.createElement('canvas');
      try {
        const k=Math.min(1,1200/Math.max(b.width,b.height));c.width=Math.max(1,Math.round(b.width*k));c.height=Math.max(1,Math.round(b.height*k));
        c.getContext('2d').drawImage(b,0,0,c.width,c.height);body.image=c.toDataURL('image/jpeg',.92).split(',')[1];
      }finally{b.close();c.width=c.height=0;}
    }
  }
  const res=await fetch('/brief',{method:'POST',body:JSON.stringify(body),signal:AbortSignal.timeout(420000)});
  if(!res.ok)throw Error((await res.json()).problem||'로컬 AI에 연결하지 못했습니다.');
  const rows=(await res.text()).trim().split('\n').map(s=>JSON.parse(s));
  if(epoch!==generation)return;
  const last=rows.at(-1);
  if(last.type!=='done')throw Error(last.data||'로컬 AI 분석이 끝나지 않았습니다.');
  const {intent,check,observation,model}=last.data;
  text('proposal',[model+' · 제안',intent,observation?'이미지 관찰 후보 · '+observation:'','검토 제안 · '+check].filter(Boolean).join('\n'));
  $('apply').onclick=()=>{field('request',intent);changed();};$('insight').hidden=false;
  message('원래 조건을 확인한 뒤 필요한 제안만 적용하세요.');
});
async function init(){
  await reload();
  if(!['127.0.0.1','localhost','[::1]'].includes(location.hostname))$('ask').hidden=true;
  const key=new URL(location.href).searchParams.get('from');
  if(!key)return;
  const source=await Handoff.take(key);window.history.replaceState(null,'',location.pathname);
  if(!source?.file)return;
  const bag=new DataTransfer();bag.items.add(source.file);$('original').files=bag.files;
  field('request',source.request||'원본 구도와 구조를 유지하며 건축 사진처럼 실사화해 줘.');
  field('previous',source.prompt);field('domain','architecture');
  if(source.facts?.camera)field('env','원본 카메라 · '+JSON.stringify(source.facts.camera).slice(0,220));
  await readFiles();
}
init().catch(e=>message(e.message,true));
