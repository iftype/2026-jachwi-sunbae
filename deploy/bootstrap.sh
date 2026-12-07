#!/usr/bin/env bash
# 저장소를 EC2에 복사한 후 sudo bash deploy/bootstrap.sh 로 실행한다.
set -euo pipefail
[[ ${EUID} -eq 0 ]] || { echo 'sudo로 실행해야 한다.' >&2; exit 1; }
# shellcheck disable=SC1091
source /etc/os-release
[[ ${ID} == amzn && ${VERSION_ID} == 2023 && $(uname -m) == aarch64 ]] || {
    echo 'Amazon Linux 2023 ARM64 전용 스크립트다.' >&2; exit 1;
}
ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
# curl-minimal은 AL2023 기본 curl 구현이다. full curl과의 패키지 충돌을 피한다.
dnf install -y java-21-amazon-corretto-devel nginx awscli-2 curl-minimal jq \
    tar gzip unzip python3 util-linux findutils shadow-utils logrotate amazon-ssm-agent
id jachwi >/dev/null 2>&1 || useradd --system --user-group --no-create-home --shell /sbin/nologin jachwi
install -d -o root -g root -m 0755 /opt/jachwi-sunbae /opt/jachwi-sunbae/releases \
    /opt/jachwi-sunbae/bin /var/www/jachwi-sunbae
# current는 첫 배포 시 릴리스 심볼릭 링크로 바꾼다. 기존 링크·내용은 유지한다.
[[ -e /opt/jachwi-sunbae/current || -L /opt/jachwi-sunbae/current ]] || \
    install -d -o root -g root -m 0755 /opt/jachwi-sunbae/current
install -d -o root -g jachwi -m 0750 /etc/jachwi-sunbae /etc/jachwi-sunbae/firebase
install -d -o jachwi -g jachwi -m 0750 /var/log/jachwi-sunbae /var/log/jachwi-sunbae/archive
install -d -o root -g root -m 0700 /var/log/jachwi-diagnostics
find /var/log/jachwi-sunbae -maxdepth 1 -type f -name 'gc.log*' -exec chown jachwi:jachwi {} +
install -o root -g root -m 0755 "${ROOT}/deploy/deploy-release.sh" /opt/jachwi-sunbae/bin/
for script in validate.sh log_service_exit.sh import-rental-transactions.sh import-transit-network.sh; do
    install -o root -g root -m 0755 "${ROOT}/backend/deploy/scripts/${script}" /opt/jachwi-sunbae/bin/
done
install -o root -g root -m 0755 "${ROOT}/backend/deploy/scripts/jachwi-thread-dump.sh" /usr/local/sbin/jachwi-thread-dump
install -o root -g root -m 0644 "${ROOT}/backend/deploy/scripts/jachwi-thread-dumps.logrotate" /etc/logrotate.d/jachwi-thread-dumps
install -o root -g root -m 0644 "${ROOT}/backend/deploy/jachwi-sunbae.service" /etc/systemd/system/jachwi-sunbae.service
WEB_LINK=/var/www/jachwi-sunbae/current
if [[ -e ${WEB_LINK} || -L ${WEB_LINK} ]]; then
    [[ -L ${WEB_LINK} && $(readlink "${WEB_LINK}") == /opt/jachwi-sunbae/current/frontend ]] || {
        echo "기존 정적 파일 경로를 먼저 확인해야 한다: ${WEB_LINK}" >&2; exit 1;
    }
else
    ln -s /opt/jachwi-sunbae/current/frontend "${WEB_LINK}"
fi
# Certbot이 수정한 HTTPS 설정을 재실행으로 덮어쓰지 않는다.
if [[ ! -e /etc/nginx/conf.d/jachwi-sunbae.conf ]]; then
    install -o root -g root -m 0644 "${ROOT}/deploy/nginx/jachwi-sunbae.conf" /etc/nginx/conf.d/jachwi-sunbae.conf
fi
# SELinux enforcing 이미지에서는 프록시 연결과 정적 파일 접근을 허용한다.
if command -v getenforce >/dev/null && [[ $(getenforce) != Disabled ]]; then
    dnf install -y policycoreutils-python-utils
    setsebool -P httpd_can_network_connect 1
    semanage fcontext -a -t httpd_sys_content_t '/opt/jachwi-sunbae/releases(/.*)?' 2>/dev/null || \
        semanage fcontext -m -t httpd_sys_content_t '/opt/jachwi-sunbae/releases(/.*)?'
    restorecon -R /opt/jachwi-sunbae /var/www/jachwi-sunbae
fi
nginx -t
systemctl daemon-reload
systemctl enable jachwi-sunbae
systemctl enable --now nginx amazon-ssm-agent
systemctl reload nginx
# app.env와 Firebase JSON은 생성·수정하지 않는다. 앱 기동은 배포 단계에서 한다.
echo '기반 설치 완료. 운영 환경변수와 Firebase 파일을 별도로 준비한 뒤 배포한다.'
