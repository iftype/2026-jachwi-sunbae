#!/usr/bin/env bash
# release-test.sh가 띄운 폐기용 AL2023 컨테이너 전용. 패키지 설치·systemd만 모의 처리한다.
set -euo pipefail
[[ ${JACHWI_BOOTSTRAP_TEST:-} == container && ${EUID} -eq 0 ]] || exit 1
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
mkdir -p "$WORK/bin" /etc/jachwi-sunbae/firebase /etc/nginx/conf.d
printf 'KEEP=existing\n' > /etc/jachwi-sunbae/app.env
printf '{"keep":true}\n' > /etc/jachwi-sunbae/firebase/service-account.json
chmod 0600 /etc/jachwi-sunbae/app.env
cat > "$WORK/bin/dnf" <<'MOCK'
#!/usr/bin/env bash
exit 0
MOCK
cat > "$WORK/bin/systemctl" <<'MOCK'
#!/usr/bin/env bash
printf '%s\n' "$*" >> /tmp/bootstrap-systemctl.calls
MOCK
# CI는 x86_64 runner에서도 설치 절차를 검증한다. 실제 bootstrap의 ARM64 제한은 유지한다.
cat > "$WORK/bin/uname" <<'MOCK'
#!/usr/bin/env bash
echo aarch64
MOCK
chmod +x "$WORK/bin/"*
export PATH="$WORK/bin:$PATH"
bash /repo/deploy/bootstrap.sh
[[ $(cat /etc/jachwi-sunbae/app.env) == KEEP=existing ]]
[[ $(stat -c %a /etc/jachwi-sunbae/app.env) == 600 ]]
[[ $(cat /etc/jachwi-sunbae/firebase/service-account.json) == '{"keep":true}' ]]
[[ $(readlink /var/www/jachwi-sunbae/current) == /opt/jachwi-sunbae/current/frontend ]]
[[ $(stat -c '%U:%G:%a' /opt/jachwi-sunbae/bin/deploy-release.sh) == root:root:755 ]]
[[ $(stat -c '%U:%G:%a' /var/log/jachwi-sunbae) == jachwi:jachwi:750 ]]
# 재실행이 운영 설정과 현재 릴리스를 덮어쓰지 않아야 한다.
printf '\n# certbot-managed-existing-config\n' >> /etc/nginx/conf.d/jachwi-sunbae.conf
cp /etc/nginx/conf.d/jachwi-sunbae.conf "$WORK/nginx.conf"
rmdir /opt/jachwi-sunbae/current
mkdir -p /opt/jachwi-sunbae/releases/existing/frontend
ln -s /opt/jachwi-sunbae/releases/existing /opt/jachwi-sunbae/current
bash /repo/deploy/bootstrap.sh
cmp /etc/nginx/conf.d/jachwi-sunbae.conf "$WORK/nginx.conf"
[[ $(readlink /opt/jachwi-sunbae/current) == /opt/jachwi-sunbae/releases/existing ]]
[[ $(cat /etc/jachwi-sunbae/app.env) == KEEP=existing ]]
! grep -Eq '^(start|restart|enable --now) jachwi-sunbae' /tmp/bootstrap-systemctl.calls
systemd-analyze verify /etc/systemd/system/jachwi-sunbae.service
echo 'PASS: bootstrap 파일 권한·비밀 파일 보존·재실행·systemd 검증'
