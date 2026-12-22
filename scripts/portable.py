"""기존 smart 화면과 동일한 수동 설정·비교 도구를 외부 요청 없는 HTML로 묶는다."""
import re
from pathlib import Path
root = Path(__file__).resolve().parents[1]
source = root / 'smart'
html = (source / 'index.html').read_text()
html = re.sub(r'<link rel="stylesheet" href="([^"]+)">', lambda m: '<style>' + (source/m[1]).read_text() + '</style>', html)
html = re.sub(r'<script src="([^"]+)"></script>', lambda m: '<script>' + (source/m[1]).read_text().replace('</script', r'<\/script') + '</script>', html)
html = re.sub(r'<a [^>]*href="../studio/">[^<]+</a>', '', html)
html = html.replace('SketchUp 파일이 있다면 ', '')
html = html.replace('<a href="prompt/">Prompt Studio ↗</a>', '')
assert '<script src=' not in html and 'rel="stylesheet"' not in html
out = root / 'release'
out.mkdir(exist_ok=True)
with (out / '사진으로 시작.html').open('x') as f:
    f.write(html)
