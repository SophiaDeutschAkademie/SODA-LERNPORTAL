#!/bin/sh
# 눈치코치의 자료(nunchikochi/daten/*.json)를 SODA-Lehrwerk의 자료로 다시 만듭니다. Node 20 이상, Python 3과 beautifulsoup4 · lxml이 필요합니다.
# 쓰는 법: tools/nunchikochi/daten.sh ../SODA-Lehrwerk
set -e
LW="$(cd "${1:?SODA-Lehrwerk 폴더를 적어 주십시오}" && pwd)/"
D="$(cd "$(dirname "$0")" && pwd)"
OUT="${OUT:-$(cd "$D/../../nunchikochi/daten" && pwd)/}"
T="$(mktemp -d)"
trap 'rm -rf "$T"' EXIT
export LW OUT PYTHONPATH="$D" PYTHONDONTWRITEBYTECODE=1
cd "$T"
node "$D/roh.mjs"
python3 "$D/build.py"
python3 "$D/reden.py"
