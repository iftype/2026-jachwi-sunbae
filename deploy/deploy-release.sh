#!/usr/bin/env bash
set -Eeuo pipefail
umask 022
[[ ${EUID} -eq 0 ]] || { echo 'sudo로 실행해야 한다.' >&2; exit 1; }
[[ $# -eq 1 && $1 =~ ^[0-9a-f]{40}$ ]] || { echo '40자리 commit SHA 하나가 필요하다.' >&2; exit 1; }
SHA=$1
APP=/opt/jachwi-sunbae
RELEASE=${APP}/releases/${SHA}
S3_BUCKET=${S3_BUCKET:-jachwi-sunbae-prod-370478231524}
AWS_REGION=${AWS_REGION:-ap-northeast-2}
export AWS_REGION AWS_DEFAULT_REGION=${AWS_REGION}
export AWS_PAGER='' AWS_RETRY_MODE=standard AWS_MAX_ATTEMPTS=3
exec 9>/run/lock/jachwi-sunbae-deploy.lock
flock -n 9 || { echo '다른 배포가 진행 중이다.' >&2; exit 1; }
[[ -s /etc/jachwi-sunbae/app.env ]] || { echo 'app.env가 없다.' >&2; exit 1; }
[[ -s /etc/jachwi-sunbae/firebase/service-account.json ]] || { echo 'Firebase 인증 파일이 없다.' >&2; exit 1; }
[[ -L /var/www/jachwi-sunbae/current && $(readlink /var/www/jachwi-sunbae/current) == "${APP}/current/frontend" ]] || {
    echo 'bootstrap의 정적 파일 링크가 필요하다.' >&2; exit 1;
}
PREVIOUS=''
if [[ -L ${APP}/current ]]; then
    PREVIOUS=$(readlink -f "${APP}/current")
    [[ ${PREVIOUS} == "${APP}/releases/"* && -f ${PREVIOUS}/.healthy ]] || {
        echo '현재 릴리스의 정상 배포 기록이 없다. 수동 확인이 필요하다.' >&2; exit 1;
    }
elif [[ -d ${APP}/current ]]; then
    # bootstrap이 만든 빈 디렉터리만 제거한다. 기존 데이터가 있으면 실패한다.
    rmdir "${APP}/current"
elif [[ -e ${APP}/current ]]; then
    echo 'current는 디렉터리 또는 심볼릭 링크여야 한다.' >&2; exit 1
fi
STAGING=''
ACTIVATED=0
switch_release() {
    ln -s "$1" "${APP}/.current-next" &&
        mv -Tf "${APP}/.current-next" "${APP}/current"
}
finish() {
    local result=$?
    trap - EXIT INT TERM
    set +e
    rm -f "${APP}/.current-next"
    [[ -z ${STAGING} ]] || rm -rf -- "${STAGING}"
    if (( result != 0 && ACTIVATED == 1 )); then
        echo "배포 실패: ${SHA}. 이전 릴리스 복구를 시작한다." >&2
        if [[ -n ${PREVIOUS} ]]; then
            if switch_release "${PREVIOUS}" && systemctl reset-failed jachwi-sunbae && \
                systemctl restart jachwi-sunbae && timeout --kill-after=10s 300s "${APP}/bin/validate.sh"; then
                echo "이전 릴리스 복구 완료: ${PREVIOUS##*/}" >&2
            else
                echo '롤백도 실패했다. systemd 로그와 환경변수를 확인해야 한다.' >&2
            fi
        else
            systemctl stop jachwi-sunbae
            rm -f "${APP}/current"
            echo '첫 배포여서 이전 릴리스가 없다. 서비스를 중지했다.' >&2
        fi
    fi
    exit "${result}"
}
trap finish EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
if [[ ! -e ${RELEASE} ]]; then
    STAGING=$(mktemp -d "${APP}/releases/.${SHA}.XXXXXX")
    timeout --kill-after=10s 240s aws s3 cp "s3://${S3_BUCKET}/deploy/${SHA}/backend.jar" "${STAGING}/app.jar" --only-show-errors
    timeout --kill-after=10s 240s aws s3 cp "s3://${S3_BUCKET}/deploy/${SHA}/frontend.tar.gz" "${STAGING}/frontend.tar.gz" --only-show-errors
    [[ -s ${STAGING}/app.jar ]]
    # root로 압축 해제하기 전에 경로 탈출, 링크, 특수 파일을 거부한다.
    python3 - "${STAGING}/frontend.tar.gz" <<'PY'
import pathlib, sys, tarfile
with tarfile.open(sys.argv[1], 'r:gz') as archive:
    for item in archive.getmembers():
        path = pathlib.PurePosixPath(item.name)
        if path.is_absolute() or '..' in path.parts or not (item.isfile() or item.isdir()):
            raise SystemExit('허용하지 않는 frontend archive 항목: ' + item.name)
PY
    mkdir "${STAGING}/frontend"
    tar -xzf "${STAGING}/frontend.tar.gz" --no-same-owner --no-same-permissions -C "${STAGING}/frontend"
    rm "${STAGING}/frontend.tar.gz"
    [[ -s ${STAGING}/frontend/index.html ]]
    jq -e --arg sha "${SHA}" '.commit == $sha' "${STAGING}/frontend/version.json" >/dev/null
    # 열린 탭의 지연 로딩과 캐시된 manifest를 위해 이전 contenthash 자산을 보존한다.
    if [[ -n ${PREVIOUS} ]]; then
        python3 - "${PREVIOUS}/frontend" "${STAGING}/frontend" <<'PY'
import pathlib, re, shutil, sys
old, new = map(pathlib.Path, sys.argv[1:])
for source in old.rglob('*'):
    if source.is_file() and re.search(r'\.[0-9a-f]{12,}\.', source.name):
        target = new / source.relative_to(old)
        if not target.exists():
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(source, target)
PY
    fi
    printf '%s\n' "${SHA}" > "${STAGING}/deployment-revision.txt"
    chown -R root:root "${STAGING}"
    find "${STAGING}" -type d -exec chmod 0755 {} +
    find "${STAGING}" -type f -exec chmod 0644 {} +
    chown root:jachwi "${STAGING}/app.jar"
    chmod 0640 "${STAGING}/app.jar"
    touch "${STAGING}/.ready"
    mv "${STAGING}" "${RELEASE}"
    STAGING=''
fi
[[ -f ${RELEASE}/.ready && -s ${RELEASE}/app.jar && -s ${RELEASE}/frontend/index.html ]]
[[ $(cat "${RELEASE}/deployment-revision.txt") == "${SHA}" ]]
if command -v restorecon >/dev/null; then restorecon -R "${RELEASE}"; fi
nginx -t
# 단일 링크를 바꾸면 백엔드와 정적 파일이 같은 릴리스를 가리킨다.
ACTIVATED=1
switch_release "${RELEASE}"
systemctl reset-failed jachwi-sunbae
systemctl restart jachwi-sunbae
timeout --kill-after=10s 300s "${APP}/bin/validate.sh"
# DNS·인증서 없이도 Nginx의 www 가상 호스트와 실제 배포 파일을 검증한다.
# Certbot의 HTTP→HTTPS 리다이렉트도 로컬 443으로 따라간다.
WEB_VERSION=$(curl -fsSL --max-time 15 --noproxy '*' \
    --resolve www.jachwi-sunbae.kr:80:127.0.0.1 --resolve www.jachwi-sunbae.kr:443:127.0.0.1 \
    http://www.jachwi-sunbae.kr/version.json)
jq -e --arg sha "${SHA}" '.commit == $sha' <<< "${WEB_VERSION}" >/dev/null
touch "${RELEASE}/.healthy"
echo "배포 성공: ${SHA}"
