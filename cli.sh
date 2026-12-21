#!/usr/bin/env bash
# 실사화 프롬프트 제작기 명령(macOS, 리눅스): ./cli.sh setup|start|stop|doctor|update|version
exec node "$(dirname "$0")/cli.js" "$@"
