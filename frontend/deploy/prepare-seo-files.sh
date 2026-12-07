#!/usr/bin/env bash
# 운영 패키징 전에 검색 제외 태그가 섞이지 않았는지 확인한다.
set -euo pipefail
[[ ${1:-} == prod ]] || { echo 'prod 환경만 지원한다.' >&2; exit 1; }
DIST_DIR="${2:?dist 경로가 필요하다.}"
[[ -s ${DIST_DIR}/index.html ]]
if grep -Eqi '<meta[^>]+name="robots"[^>]+noindex' "${DIST_DIR}/index.html"; then
    echo '운영 index.html에 noindex가 들어 있다.' >&2
    exit 1
fi
