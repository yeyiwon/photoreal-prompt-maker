"""로컬 Chrome + 기존 Playwright. 테스트 서버와 브라우저 프로필은 실행마다 분리한다."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from contextlib import contextmanager
import os, sys, subprocess, re
ROOT = Path(__file__).resolve().parents[1]
os.chdir(ROOT)
@contextmanager
def local():
    with subprocess.Popen(['node','smart/server.js','--test-server'],env=dict(os.environ,PORT='0'),stdout=subprocess.PIPE,text=True) as proc:
        try:
            for line in proc.stdout:
                print(line.strip(),flush=True)
                url=re.search(r'http://localhost:\d+',line)
                if url:
                    yield url[0]
                    return
            raise RuntimeError('서버 오류')
        finally:
            proc.terminate()
            proc.wait(timeout=8)
def run(p,url):
    p.on('pageerror',lambda error: print('ERROR',error,flush=True))
    p.on('console',lambda m: print(m.text[:180],flush=True) if m.type=='error' else None)
    p.set_default_timeout(20000)
    click=p.click
    file=p.set_input_files
    if len(sys.argv)>1:
        p.goto(url+'/studio/')
        file('#file',sys.argv[1])
        p.wait_for_function("!!window.studio || document.querySelector('#note').classList.contains('bad')",timeout=120000)
        print(p.inner_text('#note'),flush=True)
        assert p.evaluate('!!window.studio')
        # 바닥 인식과 관계없이 확대와 높이 이동을 각각 확인한다.
        camera = lambda: p.evaluate('[studio.E.camera.fov, studio.E.camera.position.y]')
        for mode in ('orbit', 'walk'):
            if mode == 'walk':
                click('#settings')
                click('#mode-walk')
                click('#settings')
            angle, height = camera()
            p.locator('#view').dispatch_event('wheel', dict(deltaY=-120))
            assert camera()[0] < angle and camera()[1] == height
            p.locator('#view').dispatch_event('wheel', dict(deltaY=120))
            assert abs(camera()[0]-angle) < .001
            click('#lowerView')
            assert abs(camera()[1]-height+.25) < .001
            click('#raiseView')
            assert abs(camera()[1]-height) < .001
        click('#homeView')
        with p.expect_download(timeout=90000) as dl:
            click('#png')
        assert dl.value.path().read_bytes()[:8] == b'\x89PNG\r\n\x1a\n'
        click('#render')
        p.wait_for_selector('#copyFrame',timeout=100000)
        print(p.inner_text('#dimensions'),p.inner_text('summary'),flush=True)
        assert '1920' in p.inner_text('#dimensions')
        p.fill('#request','책장과 글자, 천장 구조는 그대로 두고 부드러운 오후의 빛으로 해줘.')
        click('#go')
        p.wait_for_function("document.querySelector('#prompt') || document.querySelector('#alert').textContent",timeout=360000)
        print('AI',p.inner_text('#alert'),p.locator('.say').all_text_contents(),flush=True)
        text=p.input_value('#prompt')
        assert 'vertical field of view' in text and 'book covers' in text
        print('영어',len(text.split()),flush=True)
        p.get_by_role('button',name='한국어',exact=True).click()
        p.wait_for_selector('#prompt[lang=ko]',timeout=180000)
        print('한국어',len(p.input_value('#prompt')),flush=True)
        return
    p.goto(url+'/smart/')
    click('[data-mode=hand]')
    source=Path('v2/benchmark/images/S1-lounge-source.png')
    file('#file',source)
    p.wait_for_selector('#prompt')
    print('original',p.inner_text('#dimensions'),flush=True)
    click('#plus'); click('#protect')
    r=p.locator('#board').bounding_box()
    p.mouse.move(r['x']+60,r['y']+50);p.mouse.down()
    p.mouse.move(r['x']+200,r['y']+155,steps=6);p.mouse.up()
    assert 'Keep these regions' in p.input_value('#prompt')
    with p.expect_download() as dl:
        click('#saveFrame')
    assert dl.value.path().read_bytes()==source.read_bytes()
    print('PNG identical',flush=True)
    click('#copyFrame')
    p.wait_for_function("document.querySelector('#transferStatus').innerText.includes('붙여넣')")
    print('clipboard',p.evaluate("""async()=>{const [item]=await navigator.clipboard.read();const b=await createImageBitmap(await item.getType('image/png'));return [b.width,b.height]}"""),flush=True)
    click('#fit')
    p.select_option('#target','gemini')
    assert 'sole visual reference' in p.input_value('#prompt')
    p.get_by_role('button',name='한국어',exact=True).click()
    assert '보존 영역' in p.input_value('#prompt')
    p.fill('#prompt','수정한 프롬프트')
    click('#quickCopy')
    assert p.evaluate('navigator.clipboard.readText()')=='수정한 프롬프트'
    p.wait_for_timeout(650);p.reload();p.wait_for_selector('#prompt')
    assert p.input_value('#prompt')=='수정한 프롬프트'
    for w in [390,1280]:
        p.set_viewport_size(dict(width=w,height=850))
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
        if os.getenv('PPM_SCREEN'): p.screenshot(path=os.environ['PPM_SCREEN']+str(w)+'.png')
    file('#result','step02/results/D.png')
    p.wait_for_selector('#remark')
    print(p.inner_text('#panel')[:360],flush=True)
    ocr=p.get_by_text('글자 위치와 내용 대조',exact=True)
    if ocr.count():
        ocr.click()
        p.wait_for_function("document.querySelector('#panel').innerText.match(/원본 글자|읽힌 글자/)",timeout=65000)
        print('ocr',p.inner_text('#panel')[:125],flush=True)
    if p.locator('.spot input').count(): p.locator('.spot input').first.check()
    p.fill('#remark','원래 책 표지 복원');click('#fix')
    assert '원래 책 표지 복원' in p.input_value('#prompt')
    print('repair OK',flush=True)
    file('#recheck',source)
    p.wait_for_selector('#approve')
    assert p.is_disabled('#approve')
    for cb in p.locator('.spot input').all():
        if cb.is_checked(): cb.uncheck()
    for cb in p.locator('div:has(> #approve) input').all(): cb.check()
    click('#approve')
    p.get_by_text('직접 승인한 결과',exact=True).wait_for()
    print('manual confirmation OK',flush=True)
    p.evaluate("Object.defineProperty(navigator, 'clipboard', {value:undefined})")
    click('#copyFrame')
    assert '차단' in p.inner_text('#transferStatus')
    print('fallback OK',flush=True)
with local() as url, sync_playwright() as driver:
    browser=driver.chromium.launch(channel='chrome', headless=True)
    try:
        ctx=browser.new_context(permissions=['clipboard-read','clipboard-write'])
        run(ctx.new_page(),url)
    finally: browser.close()
