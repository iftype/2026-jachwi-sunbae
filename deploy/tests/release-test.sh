#!/usr/bin/env bash
# 실제 호스트와 AWS에 쓰지 않는다. 모든 테스트는 폐기되는 로컬 컨테이너 안에서 실행한다.
set -euo pipefail
ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)
docker build -q -t jachwi-deployment-test -f "${ROOT}/deploy/tests/Dockerfile" "${ROOT}/deploy/tests"
docker run --rm --network none -v "${ROOT}:/repo:ro" jachwi-deployment-test \
    python3 /repo/deploy/tests/release_test.py
docker run --rm --network none -v "${ROOT}:/repo:ro" jachwi-deployment-test \
    python3 /repo/deploy/tests/nginx_test.py
docker run --rm --network none -e JACHWI_BOOTSTRAP_TEST=container -v "${ROOT}:/repo:ro" jachwi-deployment-test \
    bash /repo/deploy/tests/bootstrap-test.sh
docker run --rm --network none -v "${ROOT}:/repo:ro" jachwi-deployment-test \
    python3 /repo/deploy/tests/ssm_test.py
