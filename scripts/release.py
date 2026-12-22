"""배포 ZIP을 만든다: python3 -I scripts/release.py → release/photoreal-prompt-maker-버전-macos.zip, -windows.zip

커밋된 파일만 담는다(git archive). 그래서 커밋하지 않은 개인 파일(SketchUp 모델, 캡처, 백업, 로그, .env)은 들어갈 수 없다.
시험, 벤치마크, 연구 문서, Mac 앱 빌드와 Vercel 설정은 뺀다. OS마다 다른 OS용 스크립트를 뺀다.
이름은 UTF-8로 적어 Windows 탐색기에서도 한국어 파일 이름이 깨지지 않게 한다.
"""
import fnmatch
import io
import json
import pathlib
import re
import subprocess
import tarfile
import sys
import zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
VERSION = json.loads((ROOT / "package.json").read_text())["version"]
NAME = f"photoreal-prompt-maker-{VERSION}"
DEV = ["scripts/cover-views.py", "scripts/cover-features.js", "scripts/train-covers.py", "HANDOFF.md", ".env.example", "docs/readme/*.js", "docs/readme/*.html", "scripts/portable.py", "test/*", ".github/*", "step03/*", "*.test.js", "smart/bench/*", "v2/benchmark/*", "smart/score-eyes.js", "mac/*", "scripts/pack.sh", "scripts/skp-web.sh", "scripts/release.py",
       "vercel.json", ".vercelignore", ".gitignore", ".gitattributes", "DEPLOY.md", "ARCHVIZ_RESEARCH.md", "PROMPT_ENGINE_V2.md", "PROJECT_AUDIT.md", "QUALITY_BENCHMARK.md",
       "DEVELOPMENT_ROADMAP.md", "docs/research.md", "*/REPORT.md", "*.command"]
ONLY = {"macos": ["*.bat", "*.ps1"], "windows": ["*.sh", "*.swift"]}
# 배포본에 있으면 안 되는 것. 하나라도 있으면 멈춘다
BAD_NAME = re.compile(r"\.(skp|glb|env|key|pem)$|(^|/)(backup|dist|검증용|samples|\.build|\.run)/", re.I)
BAD_TEXT = re.compile(rb"/Users/[a-z]|sk-[A-Za-z0-9]{20}|AKIA[0-9A-Z]{16}")
# 만든 사람의 메일 주소도 찾는다. 주소를 이 파일에 적지 않으려고 git 설정에서 읽는다
EMAIL = subprocess.run(["git", "config", "user.email"], cwd=ROOT, capture_output=True, text=True).stdout.strip().encode()


def preview_files():
    # 작업 사본에서 시험용 ZIP을 만든다. 미추적 자료를 자동으로 포함하지 않는다.
    tracked = subprocess.check_output(["git", "ls-files", "-z"], cwd=ROOT).decode().split("\0")
    names = set(tracked) - {""}
    names.update(["smart/frame.js", "smart/review.js", "smart/covers.js", "smart/cover-net.js", "smart/providers.js", "studio/facts.js", "docs/빠른 시작.md"])
    names.update(['smart/prompt/index.html', 'smart/prompt/studio.css', 'smart/prompt/compiler.mjs', 'smart/prompt/review.mjs', 'smart/prompt/app.mjs'])
    names.update('smart/prompt/domains/' + k + '.mjs' for k in 'architecture edit product portrait video motion carousel ux web game research marketing cloud'.split())
    for name in sorted(names):
        f = ROOT / name
        if not f.is_file() or f.is_symlink():
            raise RuntimeError(name)
        yield name, f.stat().st_mode, f.read_bytes()
    yield "사진으로 시작.html", 0o644, (ROOT / "release/사진으로 시작.html").read_bytes()


def files():
    tar = subprocess.run(["git", "archive", "--format=tar", "HEAD"], cwd=ROOT, check=True, capture_output=True).stdout
    with tarfile.open(fileobj=io.BytesIO(tar)) as t:
        for m in t.getmembers():
            if m.isfile():
                yield m.name, m.mode, t.extractfile(m).read()


def main():
    out = ROOT / "release"
    out.mkdir(exist_ok=True)
    if sys.argv[1:] == ["--preview"] and "-preview." in VERSION:
        every = list(preview_files())
    elif not sys.argv[1:]:
        every = list(files())
        if json.loads(next(data for name, _, data in every if name == "package.json"))["version"] != VERSION:
            raise SystemExit("커밋과 현재 버전이 다릅니다. 미리보기는 --preview로 빌드하세요.")
    else:
        raise SystemExit("시험판에서만 --preview를 사용할 수 있습니다.")
    for os_name, skip in ONLY.items():
        path = out / f"{NAME}-{os_name}.zip"
        count = 0
        with zipfile.ZipFile(path, "x", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
            for name, mode, data in every:
                if os_name == "macos" and name == "시작.command":
                    pass
                elif any(fnmatch.fnmatch(name, p) for p in DEV + skip):
                    continue
                if BAD_NAME.search(name):
                    raise SystemExit(f"배포본에 넣으면 안 되는 파일: {name}")
                # 벤더 라이브러리의 출처 설명은 개인 경로가 아니다
                if (BAD_TEXT.search(data) or (EMAIL and EMAIL in data)) and not name.startswith(("skp/vendor/", "studio/vendor/")):
                    raise SystemExit(f"개인 경로나 키처럼 보이는 글이 있습니다: {name}")
                info = zipfile.ZipInfo(f"{NAME}/{name}", date_time=(2026, 12, 21, 0, 0, 0))
                info.external_attr = (0o100755 if mode & 0o111 else 0o100644) << 16
                info.compress_type = zipfile.ZIP_DEFLATED
                z.writestr(info, data)
                count += 1
        print(f"{path.name}: 파일 {count}개, {path.stat().st_size / 1e6:.1f}MB")


main()
