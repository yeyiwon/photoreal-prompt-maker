import {issues,classify,targets,valid} from './compiler.mjs';

const digest = async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
const clean=name=>name.replace(/[\r\n[\]]/g,' ').slice(0,140);

// Never retain decoded originals. Use a small luminance grid for comparison, not for editing.
export async function inspect(file,role) {
  if(!file.size || file.size>64*1024*1024) throw Error('파일마다 0바이트보다 크고 64MB 이하인 자료를 선택하세요.');
  const name=clean(file.name);
  const hash=await digest(await file.arrayBuffer());
  const item={role,name,hash,bytes:file.size,kind:'file',summary:file.size+'바이트 · 내용 미확인'};
  if(/^image\/(jpeg|png|webp)$/.test(file.type)) {
    const b=await createImageBitmap(file);
    const c=document.createElement('canvas');
    try {
      const width=b.width,height=b.height;
      c.width=32;c.height=24;
      const g=c.getContext('2d');g.fillStyle='white';g.fillRect(0,0,32,24);g.drawImage(b,0,0,32,24);
      const p=g.getImageData(0,0,32,24).data;
      const rgb=[0,0,0],gray=[];
      for(let i=0;i<p.length;i+=4) {
        gray.push(Math.round(.299*p[i]+.587*p[i+1]+.114*p[i+2]));
        for(let k=0;k<3;k++) rgb[k]+=p[i+k];
      }
      const mean=rgb.map(n=>Math.round(n/gray.length));
      const lum=Math.round(gray.reduce((a,b)=>a+b)/gray.length);
      return {...item,kind:'image',width,height,gray,mean,lum,summary:width+'×'+height+' · 평균 밝기 '+lum+'/255'};
    } finally { b.close();c.width=c.height=0; }
  }
  if(file.type.startsWith('video/')) {
    const v=document.createElement('video'),url=URL.createObjectURL(file);
    try {
      await new Promise((ok,no)=>{
        const error=()=>{clearTimeout(timer);no(Error('재생할 수 있는 동영상 파일을 선택하세요.'));};
        const timer=setTimeout(error,12000);
        v.onloadedmetadata=()=>{clearTimeout(timer);ok();};v.onerror=error;v.preload='metadata';v.src=url;
      });
      if(!Number.isFinite(v.duration)||!v.videoWidth) throw Error('영상 길이와 크기를 확인할 수 없습니다.');
      const duration=+v.duration.toFixed(2);
      return {...item,kind:'video',duration,width:v.videoWidth,height:v.videoHeight,summary:v.videoWidth+'×'+v.videoHeight+' · '+duration+'초'};
    } finally {v.onloadedmetadata=v.onerror=null;v.removeAttribute('src');v.load();URL.revokeObjectURL(url);}
  }
  if(file.type.startsWith('text/') || /\.(txt|csv|json|md|js|jsx|ts|tsx|css|py|html|yml|yaml|sql)$/i.test(name)) {
    const text=await file.slice(0,65536).text();
    if(!text.trim() || text.includes('\0')) throw Error('읽을 수 있는 텍스트 자료가 필요합니다.');
    const lines=text.split(/\r?\n/).length;
    const numbers=[...new Set(text.match(/\d+(?:\.\d+)?%?/g)||[])].slice(0,50);
    const excerpt=text.slice(0,240).replace(/\s+/g,' ');
    return {...item,kind:'text',lines,numbers,excerpt,summary:(file.size>65536?'첫 64KiB에서 ':'')+lines+'줄 · 숫자 표현 '+numbers.length+'종'};
  }
  return item;
}
export function measure(record, result) {
  if(!result?.hash) throw Error('실제 결과 파일을 선택하세요.');
  const source=record.files.find(f=>f.role==='원본');
  const findings=[],suspect=[];
  const type=targets[record.target][1];
  if(type==='video' && result.kind!=='video' || type==='image' && result.kind!=='image')
    throw Error('대상에 맞는 실제 결과 파일을 선택해 주세요.');
  if(result.kind==='file') throw Error('내용을 확인할 수 없는 결과입니다. 이미지, 영상 또는 텍스트 파일을 선택하세요.');
  if(result.kind==='video') {
    const seconds=record.settings.find(s=>/초|seconds?/i.test(s));
    if(seconds && Math.abs(parseFloat(seconds)-result.duration)>.1) {
      findings.push('요청 길이 '+seconds+'와 실제 '+result.duration+'초가 다릅니다.');
      suspect.push('기술 제약');
    }
  }
  const ratio=record.settings.find(s=>s.includes(':'));
  if(ratio && result.width) {
    const [w,h]=ratio.split(':').map(Number);
    if(Math.abs(result.width/result.height/(w/h)-1)>.01) {findings.push('요청 화면비 '+ratio+'와 다릅니다.');suspect.push('구도');}
  }
  if(source?.hash===result.hash) findings.push('원본과 파일 내용이 같습니다.');
  if(source?.width && result.width) {
    if(Math.abs(result.width/result.height/(source.width/source.height)-1)>.01) {
      findings.push('원본과 화면 비율이 다릅니다.'); suspect.push('구도');
    }
    if(result.width<source.width || result.height<source.height) {
      findings.push('원본보다 가로 또는 세로 픽셀이 줄었습니다.');suspect.push('기술 제약');
    }
  }
  if(source?.kind==='image' && result.kind==='image') {
    const light=result.lum-source.lum, rgb=source.mean.map((n,i)=>result.mean[i]-n);
    findings.push('평균 밝기 변화 '+light+'/255 · RGB 평균 변화 '+rgb.join(', '));
    if(Math.abs(light)>25) suspect.push('조명');
    if(Math.max(...rgb)-Math.min(...rgb)>24) suspect.push('색상');
    const delta=source.gray.reduce((s,n,i)=>s+Math.abs(n-source.lum-result.gray[i]+result.lum),0)/source.gray.length;
    findings.push('밝기 평균을 뺀 32×24 격자 차이 '+delta.toFixed(1)+'/255 · 구조 변경 여부는 직접 확인');
  }
  if(result.kind==='text') {
    if(source?.kind==='text') {
      const unseen=result.numbers.filter(v=>!source.numbers.includes(v));
      if(unseen.length) {
        findings.push('표본에서 원문과 다른 숫자 '+unseen.slice(0,8).join(', ')+' · 계산 및 출처 확인');
        suspect.push('사실 오류');
      }
    }
    findings.push('결과 앞부분 '+result.excerpt);
  }
  return {findings,suspect:[...new Set(suspect)]};
}
export function evaluate(record,result,{confirmed,status,notes,categories=[],target,version}) {
  if(!confirmed || !['PASS','FAIL'].includes(status) || !notes?.trim()) throw Error('결과를 검토하고 판정과 근거를 입력하세요.');
  if(record.status!=='CANDIDATE') throw Error('이미 평가한 버전입니다. 새 후보를 만들어 주세요.');
  if(target!==record.target || version!==record.version) throw Error('평가 대상 또는 버전이 변경됐습니다. 새 후보를 만들어 주세요.');
  const measured=measure(record,result);
  const tags=status==='FAIL'?[...new Set(categories.length?categories:classify(notes))]:[];
  if(tags.some(t=>!Object.hasOwn(issues,t)) || status==='FAIL'&&!tags.length) throw Error('확인된 실패 유형을 선택하세요.');
  return {...record,status,evaluation:{...measured,status,notes:notes.trim(),categories:tags,at:Date.now(),
    resultHash:result.hash,resultName:result.name,summary:result.summary,review:'사용자 확인'}};
}
export function patch(record, correction='') {
  if(record.status!=='FAIL' || !record.evaluation?.resultHash) throw Error('확인한 실패 결과가 필요합니다.');
  const {categories}=record.evaluation;
  const lines=record.prompt.split('\n');
  const patches=categories.map(k=>{
    const i=lines.findIndex(s=>!s.startsWith('[') && issues[k][0].test(s));
    return {category:k,line:i<0?null:i+1,original:lines[i]||'',change:issues[k][1]};
  });
  const suffix=correction.trim() || patches.map(p=>p.change).filter(s=>!record.prompt.includes(s)).join('\n');
  if(!suffix || record.prompt.includes(suffix)) throw Error('같은 지시가 이미 있습니다. 바뀌어야 할 내용만 직접 적어 주세요.');
  return {...record,id:crypto.randomUUID(),parent:record.id,previous:record.prompt,patches,
    prompt:record.prompt+'\n\n[부분 수정 · '+categories.join(' / ')+']\n'+suffix,
    status:'CANDIDATE',created:Date.now(),evaluation:null};
}
export function compare(a,b) {
  if(!a || !b || a.inputKey!==b.inputKey || a.domain!==b.domain) throw Error('동일 요청·자료·작업 환경의 두 버전만 비교할 수 있습니다.');
  const same=valid(a,b.target,b.version) && valid(b,b.target,b.version);
  const verified=same && a.evaluation?.resultHash && b.evaluation?.resultHash;
  const lines=x=>x.prompt.split('\n').filter(s=>s.trim());
  const A=lines(a),B=lines(b);
  return {removed:A.filter(s=>!B.includes(s)),added:B.filter(s=>!A.includes(s)),
    verdict:verified?'A '+a.status+' → B '+b.status:!same?'모델 또는 버전 확인 후 재평가 필요':'실제 결과 검토 전 · 문장만 비교'};
}
