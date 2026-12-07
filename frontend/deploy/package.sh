#!/usr/bin/env bash
set -euo pipefail
[[ $# -eq 1 && $1 =~ ^[0-9a-f]{40}$ ]] || { echo '40자리 commit SHA가 필요하다.' >&2; exit 1; }
SCRIPT_DIR=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
FRONTEND_DIR=$(cd -- "${SCRIPT_DIR}/.." && pwd)
DIST=${FRONTEND_DIR}/dist
[[ -s ${DIST}/index.html ]]
bash "${SCRIPT_DIR}/prepare-seo-files.sh" prod "${DIST}"
# 공개 식별자만 번들에 포함한다. 개인 PostHog 키는 CI에 주입하지 않는다.
find "${DIST}" -type f -name '*.map' -delete
node - "$DIST/version.json" "$1" "$FRONTEND_DIR/package.json" <<'JS'
const fs = require('node:fs');
const [file, commit, packageFile] = process.argv.slice(2);
fs.writeFileSync(file, JSON.stringify({ version: require(packageFile).version, commit }) + '\n');
JS
tar -czf "${FRONTEND_DIR}/frontend.tar.gz" -C "${DIST}" .
