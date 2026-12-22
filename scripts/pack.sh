#!/bin/zsh
# 다른 사람에게 줄 배포본을 dist/에 만든다. 실행하는 Mac과 같은 종류(Apple 칩)의 앱이 나온다.
set -euo pipefail
cd "${0:a:h}/.."
NAME='실사화 프롬프트 제작기'
# iCloud 문서 폴더는 번들에 FinderInfo를 다시 붙인다. 로컬 임시 폴더에서 서명하고 ZIP만 옮긴다.
STAGE="$(mktemp -d /private/tmp/ppm-mac.XXXXXXXX)"
OUT="$STAGE/$NAME"; APP="$OUT/$NAME.app/Contents"; NODE="$(node -p process.execPath)"
if [[ -e "dist/$NAME.zip" ]]; then echo '기존 dist를 보존합니다. 빈 빌드 폴더에서 실행하세요.' >&2; exit 1; fi
mkdir -p dist "$APP/MacOS" "$APP/Resources/app/.build" "$APP/Resources/licenses"

# 앱에 넣을 것만 하나씩 적는다. 시험 자료, 견본, 사용자의 모델이 섞이지 않게 한다.
cp index.html style.css rules.js library.js engine.js viewer.js app.js server.js sketchup.js cloud.js "$APP/Resources/app/"
mkdir "$APP/Resources/app/"{simple,v2,step02,step04,step05,smart,studio}
cp simple/{index.html,app.js,compose.js,region.js,check.js} "$APP/Resources/app/simple/"; cp v2/{prompt,edges}.js "$APP/Resources/app/v2/"; cp step02/measure.js "$APP/Resources/app/step02/"
cp step04/{area,detect}.js "$APP/Resources/app/step04/"; cp step05/judge.js "$APP/Resources/app/step05/"; cp smart/{server,think,ko,app,eye,frame,review,covers,cover-net,providers}.js smart/{index.html,smart.css} "$APP/Resources/app/smart/"
rsync -a --exclude __pycache__ skp "$APP/Resources/app/"
# 3D 모델에서 구도 고르기. 견본 이미지와 시험 파일은 넣지 않는다
cp studio/{index.html,studio.css,app.js,model.js,engine.js,maps.js,compare.js,handoff.js,facts.js,skp-worker.js,skp-web.zip,server.js,skp.py} "$APP/Resources/app/studio/"
rsync -a studio/vendor "$APP/Resources/app/studio/"
cp skp/vendor/licenses/* "$APP/Resources/licenses/"; cp "${NODE:h:h}/LICENSE" "$APP/Resources/licenses/node.txt"; cp studio/vendor/three/LICENSE "$APP/Resources/licenses/three.txt"
cp "$NODE" "$APP/MacOS/node"
xcrun swiftc -O -parse-as-library vision/main.swift -o "$APP/Resources/app/.build/vision"
mkdir -p "$APP/Resources/app/smart/prompt/domains"
cp smart/prompt/{*.mjs,index.html,studio.css} "$APP/Resources/app/smart/prompt/"
cp smart/prompt/domains/*.mjs "$APP/Resources/app/smart/prompt/domains/"
xcrun swiftc -O -parse-as-library smart/see.swift -o "$APP/Resources/app/.build/smart-see"
xcrun swiftc -O -target arm64-apple-macos14 mac/main.swift -o "$APP/MacOS/launcher"
strip -S "$APP/MacOS/launcher" "$APP/Resources/app/.build/"{vision,smart-see}

SET="$(mktemp -d)/icon.iconset"; mkdir "$SET"
for s in 16 32 128 256 512; do
  sips -s format png -z $s $s mac/icon.svg --out "$SET/icon_${s}x${s}.png" >/dev/null
  sips -s format png -z $((s * 2)) $((s * 2)) mac/icon.svg --out "$SET/icon_${s}x${s}@2x.png" >/dev/null
done
iconutil -c icns "$SET" -o "$APP/Resources/icon.icns"; rm -rf "${SET:h}"

cat > "$APP/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>local.photoreal-prompt-maker</string>
<key>CFBundleName</key><string>$NAME</string>
<key>CFBundleExecutable</key><string>launcher</string>
<key>CFBundleIconFile</key><string>icon</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>2.4.0</string>
<key>CFBundleVersion</key><string>6</string>
<key>CFBundleDevelopmentRegion</key><string>ko</string>
<key>LSMinimumSystemVersion</key><string>14.0</string>
</dict></plist>
PLIST
# 개인 인증서로 서명하면 이름이 들어가므로 이름 없는 서명만 한다.
codesign --force --sign - "$APP/Resources/app/.build/"{vision,smart-see}
codesign --force --sign - "$OUT/$NAME.app"

# 서버 없이 파일 하나로 열리는 브라우저용. 쉬운 화면이 먼저이고 기존 화면은 그 안의 링크로 연다
node - "$OUT" <<'JS'
const fs = require('fs'); const path = require('path');
for (const [from, to] of [['simple/index.html', '브라우저용.html'], ['index.html', '자세한 화면.html']]) {
  const read = (f) => fs.readFileSync(path.join(path.dirname(from), f), 'utf8');
  const html = fs.readFileSync(from, 'utf8')
    .replace(/<link rel="stylesheet" href="([\w./]+)">/, (_, f) => `<style>\n${read(f)}</style>`)
    .replace(/<script src="([\w./]+)"><\/script>/g, (_, f) => `<script>\n${read(f).replace(/<\/script/g, '<\\/script')}</script>`)
    .replace('href="../index.html"', 'href="자세한 화면.html"');
  if (/(?:src|href)="[\w./-]+\.(?:js|css)"|href="\.\./.test(html)) throw new Error('파일로 남은 참조가 있습니다');
  fs.writeFileSync(path.join(process.argv[2], to), html);
}
JS
cp mac/사용방법.html "$OUT/사용 방법.html"

# 이 컴퓨터의 사용자 이름, 개인 경로, 키가 남아 있으면 만들지 않는다. 이메일은 git 설정에서 읽는다.
MAIL="$(git config user.email || true)"
if grep -rlaF -e "$HOME" -e "$USER" ${MAIL:+-e "$MAIL"} "$OUT" || grep -rlE 'sk-[A-Za-z0-9_-]{20,}' --include='*.js' --include='*.html' "$OUT"; then echo '개인 정보가 들어 있어 멈췄습니다.' >&2; exit 1; fi
codesign --verify --deep --strict "$OUT/$NAME.app"
ditto -c -k --norsrc --keepParent "$OUT" "dist/$NAME.zip"
# ditto는 이름이 UTF-8이라는 표시를 하지 않아 한국어 Windows에서 이름이 깨진다. 표시만 켜고 내용은 그대로 둔다.
python3 - "dist/$NAME.zip" <<'PY'
import struct, sys, zipfile
with zipfile.ZipFile(sys.argv[1]) as z: at, count, files = z.start_dir, len(z.infolist()), [i.header_offset for i in z.infolist()]
def mark(f, at): f.seek(at); flags = struct.unpack('<H', f.read(2))[0]; f.seek(at); f.write(struct.pack('<H', flags | 0x800))
with open(sys.argv[1], 'r+b') as f:
    for start in files: mark(f, start + 6)
    for _ in range(count):
        f.seek(at); head = f.read(46); assert head[:4] == b'PK\1\2'
        mark(f, at + 8); at += 46 + sum(struct.unpack('<3H', head[28:34]))
with zipfile.ZipFile(sys.argv[1]) as z: assert z.testzip() is None and all(i.flag_bits & 0x800 for i in z.infolist())
PY
du -sh "$OUT" "dist/$NAME.zip"
echo "검증한 앱 빌드 경로 $STAGE"
