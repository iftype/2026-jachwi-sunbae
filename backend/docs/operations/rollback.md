# 롤백

배포 스크립트는 같은 릴리스 디렉터리에 JAR와 React 파일을 저장한다. `/opt/jachwi-sunbae/current`를 바꾸면 두 서비스의 파일이 함께 전환된다.

## 자동 복구

다운로드·압축 검증 실패는 현재 릴리스에 영향을 주지 않는다. 링크 전환 후 재시작, health, 백엔드 commit 또는 프론트 commit 검증이 실패하면 직전 `.healthy` 릴리스로 링크를 복원하고 systemd를 재시작한다. localhost health와 backend commit도 다시 검증한다. 복구에 성공해도 SSM과 GitHub Actions에는 실패를 반환한다.

첫 배포에는 이전 릴리스가 없으므로 실패 시 서비스를 중지하고 current 링크를 제거한다. root 프로세스의 SIGKILL, 전원 손실, 파일시스템 장애는 셸의 복구 trap으로 처리할 수 없으므로 수동 점검이 필요하다.

## 수동 롤백

아래 명령은 실제 운영 변경이므로 장애 대응 또는 승인된 복구 작업에서만 실행한다.

1. `readlink -f /opt/jachwi-sunbae/current`와 `releases/*/.healthy`로 현재·이전 정상 SHA를 확인한다.
2. 동일한 스크립트에 이전 SHA를 전달한다. 해당 릴리스가 로컬에 있으면 다운로드 없이 재사용한다. 없으면 S3의 같은 SHA 산출물이 필요하다.

   ```bash
   sudo /opt/jachwi-sunbae/bin/deploy-release.sh <이전-정상-40자리-SHA>
   ```

3. `curl -fsS http://127.0.0.1:8080/actuator/health`, `/actuator/info`, 공개 frontend `version.json`을 확인한다.
4. GitHub main의 잘못된 변경도 PR로 되돌려 다음 push가 같은 문제를 다시 배포하지 않도록 한다.

## 데이터베이스 변경이 포함된 롤백

환경변수·Firebase 파일·DB는 자동 복구 대상이 아니다. Flyway가 이미 실행한 마이그레이션을 되돌리지 않으며, 이전 JAR가 현재 DB와 호환되는지 확인해야 한다. 이전 JAR가 현재 스키마와 호환되지 않으면 무조건 재배포하지 말고 호환 수정 또는 [RDS 백업·복원 절차](database-migrations.md#rds-백업과-복원)를 별도로 판단한다. 이번 정리는 마이그레이션 파일을 수정하지 않는다.

복구도 실패하면 `journalctl -u jachwi-sunbae -n 200 --no-pager`, `/var/log/jachwi-sunbae`, 디스크 용량, 파일 권한과 RDS 연결을 확인한다. 비밀값 파일 내용을 로그나 이슈에 붙이지 않는다.
