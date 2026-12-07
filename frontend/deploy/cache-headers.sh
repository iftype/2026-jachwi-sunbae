#!/usr/bin/env bash
# Nginx 응답을 verify-deployment.sh로 검증할 때 쓰는 캐시 정책이다.
# deploy/nginx/jachwi-sunbae.conf와 함께 갱신한다.

# 해시가 붙은 JS, CSS, 이미지, 경계 데이터. URL이 내용마다 달라 1년 동안 다시 검증하지 않는다.
CACHE_CONTROL_IMMUTABLE='public,max-age=31536000,immutable'

# index.html, version.json, 경계 manifest. 고정 URL이라 매번 재검증해 최신 해시 파일명을 받게 한다.
CACHE_CONTROL_REVALIDATE='no-cache,max-age=0,must-revalidate'
