#!/bin/zsh
# 웹에서 .skp를 읽는 Python 코드 묶음(studio/skp-web.zip)을 만든다. Pyodide가 numpy와 shapely를 주므로
# Mac용으로 컴파일된 shapely, mapbox_earcut은 넣지 않는다(넣으면 Pyodide 것을 가려 실패한다).
set -e; cd "${0:A:h}/.."
rm -f studio/skp-web.zip
zip -qrX studio/skp-web.zip skp/read.py skp/vendor/openskp skp/vendor/defusedxml studio/skp.py -x '*/__pycache__/*' '*.pyc'
ls -l studio/skp-web.zip | awk '{print $5, $9}'
