"""Build local material masks for the library fixture. Run from repo root with original .skp, new output dir."""
import base64, json, os, random, re, subprocess, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

model, out = map(Path, sys.argv[1:])
assert model.is_file()
out.mkdir(parents=True, exist_ok=False)
# Distinct reserved camera poses, never fitted. The scene itself is shared.
test = [[451,563,846,543,1.48,-7,46], [987,587,1041,368,1.49,-9,47], [683,331,525,262,1.36,-12,47]]
rng = random.Random(249)
poses = [[676,453,714,237,1.44,-7,44], [580,489,355,397,1.48,-5,51],
         [870,391,1076,435,1.50,-7,45], [755,538,936,590,1.42,-9,46]]
for i in range(44):
    poses.append([rng.randint(432,996), rng.randint(322,592), rng.choice([290,550,800,1080]),
                  rng.choice([225,380,610]), rng.uniform(1.24,1.72), rng.randint(-16,4), rng.randint(40,58)])
setup = """async () => {
 const T=await import('three'), E=studio.E, initial=E.camera.clone(), w=1200, h=675;
 const point=(x,y)=>{
    const v=initial.position.clone().set(x/640-1,1-y/360,0.6).unproject(initial).sub(initial.position);
    return initial.position.clone().addScaledVector(v,-initial.position.y/v.y);
 };
 const maps=E.model.draws.map(d=>d.material);
 const masks=maps.map(m=>new T.MeshBasicMaterial({
    color:/^cover[0-9]+(?:#[0-9]+)?$/i.test(m.name)?0xffffff:0,
    map:m.alphaTest?m.map:null,alphaTest:m.alphaTest,side:m.side
 }));
 const target=new T.WebGLRenderTarget(w,h);
 const surface=document.createElement('canvas'); surface.width=w;surface.height=h;
 const ctx=surface.getContext('2d',{willReadFrequently:true});
 window.shot=([x,y,X,Y,height,pitch,fov])=>{
    const pos=point(x,y), at=point(X,Y), c=E.camera, r=E.renderer;
    E.size(w,h,1); c.position.set(pos.x,height,pos.z);c.fov=fov;c.zoom=1;c.updateProjectionMatrix();
    c.lookAt(at.x,height+Math.tan(pitch*Math.PI/180)*Math.hypot(pos.x-at.x,pos.z-at.z),at.z);
    c.updateMatrixWorld();E.reset(); E.frame();E.frame();
    ctx.drawImage(r.domElement,0,0,w,h);
    const rgba=ctx.getImageData(0,0,w,h).data, bg=E.scene.background, pixels=new Uint8Array(rgba.length);
    try {
      E.scene.background=new T.Color(0);
      E.model.draws.forEach((d,i)=>{d.material=masks[i]});
      r.setRenderTarget(target);r.render(E.scene,c);r.readRenderTargetPixels(target,0,0,w,h,pixels);
    } finally {
      r.setRenderTarget(null);E.scene.background=bg;
      E.model.draws.forEach((d,i)=>{d.material=maps[i]});
    }
    const mask=Array(24*15).fill(0);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++)
      if(pixels[4*((h-1-y)*w+x)]>127) mask[Math.floor(y/45)*24+Math.floor(x/50)]++;
    let str='';
    for(let i=0;i<rgba.length;i+=16384)str+=String.fromCharCode(...rgba.subarray(i,i+16384));
    return {rgba:btoa(str),mask:mask.map(n=>n/2250),w,h};
 };
 return masks.filter(m=>m.color.r===1).length;
}"""
with subprocess.Popen(['node','smart/server.js','--test-server'], env=dict(os.environ,PORT='0',VISION='ollama'),
                      stdout=subprocess.PIPE,text=True) as proc:
    try:
        base=next(m[0] for line in proc.stdout if (m:=re.search(r'http://localhost:\d+',line)))
        with sync_playwright() as pw:
            browser=pw.chromium.launch(channel='chrome')
            p=browser.new_page(viewport=dict(width=1280,height=800))
            p.on('pageerror', lambda e: print('error',e))
            p.goto(base+'/studio/')
            p.set_input_files('#file',model)
            p.wait_for_function('!!window.studio',timeout=120000)
            p.wait_for_timeout(350)
            count=p.evaluate(setup)
            print('cover draws',count)
            assert count
            for i, pose in enumerate(poses+test):
                tag=('train' if i<38 else 'val' if i<len(poses) else 'test')+str(i)
                data=p.evaluate('pose=>window.shot(pose)',pose)
                (out/(tag+'.rgba')).write_bytes(base64.b64decode(data.pop('rgba')))
                (out/(tag+'.json')).write_text(json.dumps(dict(data,pose=pose)))
                print(tag,sum(v>=0.25 for v in data['mask']))
            browser.close()
    finally:
        proc.terminate()
        proc.wait(timeout=6)
