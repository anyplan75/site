#!/usr/bin/env bash
# 나라장터 입찰 로컬 조립 실행
set -euo pipefail
cd "$(dirname "$0")"
exec python3 assembler.py "$@"
