# 단일 EC2 운영 배포

운영 브랜치는 `main` 하나다. `main` push에서 GitHub Actions가 백엔드·프론트엔드·문서를 검사하고, 같은 커밋의 산출물을 S3에 올린 뒤 SSM으로 EC2 배포 스크립트를 실행한다. 이 문서와 스크립트 작성은 AWS 리소스 변경이나 실제 배포를 수행하지 않는다.

## 운영 구성

| 항목                      | 값                                                                         |
| ------------------------- | -------------------------------------------------------------------------- |
| AWS 계정 / 리전           | `370478231524` / `ap-northeast-2`                                          |
| EC2                       | `i-00df53f6351bef06b`, `52.79.123.0`, `t4g.small`                          |
| OS / JVM                  | Amazon Linux 2023 ARM64 / Java 21                                          |
| 프론트엔드                | `https://www.jachwi-sunbae.kr`                                             |
| 백엔드                    | `https://api.jachwi-sunbae.kr`                                             |
| RDS                       | `jachwi-sunbae-prod-db.c30280sa2kfd.ap-northeast-2.rds.amazonaws.com:3306` |
| DB / 엔진                 | `jachwi_sunbae_prod` / MySQL 8.4.13                                        |
| S3                        | `jachwi-sunbae-prod-370478231524`                                          |
| 사진 prefix / 배포 prefix | `jachwi-sunbae/` / `deploy/{commit-sha}/`                                  |

Nginx가 React 정적 파일, HTTPS 종료, API 프록시를 맡는다. Spring Boot는 `127.0.0.1:8080`에서만 수신한다. Docker, ALB, ASG, CloudFront, CodePipeline, CodeDeploy, Vault를 운영 경로에서 사용하지 않는다. 로컬 개발과 Testcontainers 테스트의 Docker 사용은 유지한다.

## 파일과 권한

| 경로                                               | 역할 / 권한                                              |
| -------------------------------------------------- | -------------------------------------------------------- |
| `/opt/jachwi-sunbae/releases/{sha}/app.jar`        | 실행 JAR, `0640 root:jachwi`                             |
| `/opt/jachwi-sunbae/releases/{sha}/frontend/`      | React 빌드 결과, 디렉터리 `0755`, 파일 `0644`            |
| `/opt/jachwi-sunbae/current`                       | 현재 릴리스로 향하는 심볼릭 링크                         |
| `/var/www/jachwi-sunbae/current`                   | `/opt/jachwi-sunbae/current/frontend`로 향하는 고정 링크 |
| `/opt/jachwi-sunbae/bin/`                          | root 소유 배포·검증·수동 적재 스크립트                   |
| `/etc/jachwi-sunbae/app.env`                       | 운영 환경변수의 유일한 관리 파일, `0600 root:root`       |
| `/etc/jachwi-sunbae/firebase/service-account.json` | 기존 Firebase 인증 경로, `0640 root:jachwi`              |
| `/var/log/jachwi-sunbae`                           | 기존 JSON·GC·종료 이벤트 로그, `0750 jachwi:jachwi`      |
| `/var/log/jachwi-diagnostics`                      | 기존 Thread Dump, `0700 root:root`                       |

systemd [유닛](../../deploy/jachwi-sunbae.service)은 `jachwi` 사용자로 실행하며 `Restart=on-failure`를 사용한다. 기존 Heap 비율과 GC 로그, 종료 이벤트 기록을 유지한다. `CAP_NET_BIND_SERVICE`는 필요하지 않다. 실행 인자에도 prod 프로필·loopback·8080을 고정해 이전 환경변수의 포트가 남아 있어도 외부 바인딩이 되지 않는다.

## 초기 설치

아래 명령은 **후속 EC2 작업**이다. 검토한 저장소 checkout을 EC2에 복사한 후 실행한다.

```bash
sudo bash deploy/bootstrap.sh
```

[bootstrap.sh](../../../deploy/bootstrap.sh)는 AL2023 ARM64를 검사하고 Corretto 21, Nginx, AWS CLI v2, curl, jq, Python, tar/gzip, SSM Agent와 필요한 도구를 설치한다. 사용자·디렉터리·systemd 유닛·배포 스크립트·진단 도구를 준비하며 Nginx/SSM Agent만 시작한다. 애플리케이션은 환경 파일을 준비한 뒤 배포 단계에서 시작한다.

`app.env`와 Firebase JSON을 생성하거나 덮어쓰지 않는다. 재실행해도 기존 HTTPS Nginx 설정과 릴리스 링크를 보존한다. 설정·배포 스크립트를 수정한 경우 검토한 버전을 EC2에 다시 설치해야 한다. 애플리케이션 배포는 JAR와 정적 파일만 갱신한다. Nginx 변경은 기존 Certbot 블록을 보존하면서 반영하고 `sudo nginx -t && sudo systemctl reload nginx`로 적용한다.

AL2023의 SELinux가 활성화되어 있으면 bootstrap이 프록시 연결 허용과 정적 파일 라벨을 설정한다. Java 패키지는 [AWS Corretto 21 설치 안내](https://docs.aws.amazon.com/corretto/latest/corretto-21-ug/amazon-linux-install.html)를 따른다.

## 운영 환경변수와 기능 보존

기존 운영 설정을 안전한 경로로 `/etc/jachwi-sunbae/app.env`에 옮긴다. GitHub Actions, S3 산출물, 저장소에는 비밀값을 넣지 않는다. systemd의 `KEY=value` 형식을 사용하며 `export`, 셸 실행문, 변수 치환을 넣지 않는다. 배포 스크립트가 이 파일을 `source`하거나 출력하지 않는다.

| 변수                                        | 새 운영 값                                                              |
| ------------------------------------------- | ----------------------------------------------------------------------- |
| `SPRING_PROFILES_ACTIVE`                    | `prod`                                                                  |
| `DEPLOYMENT_ENVIRONMENT`                    | `prod`                                                                  |
| `DB_HOST`                                   | `jachwi-sunbae-prod-db.c30280sa2kfd.ap-northeast-2.rds.amazonaws.com`   |
| `DB_PORT` / `DB_NAME`                       | `3306` / `jachwi_sunbae_prod`                                           |
| `DB_SSL_MODE`                               | `REQUIRED` (기존 JDBC TLS 설정 유지)                                    |
| `DB_USERNAME` / `DB_PASSWORD`               | 후속 작업에서 생성하는 전용 애플리케이션 계정. `jachwi_admin` 사용 금지 |
| `CORS_ALLOWED_ORIGINS`                      | `https://www.jachwi-sunbae.kr` 및 실제 필요한 기존 앱 Origin            |
| `PHOTO_STORAGE_REGION`                      | `ap-northeast-2`                                                        |
| `PHOTO_STORAGE_BUCKET`                      | `jachwi-sunbae-prod-370478231524`                                       |
| `PHOTO_STORAGE_KEY_PREFIX`                  | `jachwi-sunbae/`                                                        |
| `LOG_PATH`                                  | `/var/log/jachwi-sunbae`                                                |
| `MAP_PROVIDER_MODE` / `MAP_NEARBY_PROVIDER` | `public` / `kakao` (백엔드 값)                                          |

`JWT_SECRET`과 `OAUTH_TOKEN_ENCRYPTION_KEY`는 기존 값을 그대로 옮긴다. 임의로 재생성하면 기존 토큰 검증·암호문 복호화에 영향을 준다. OAuth client/secret/redirect URI, Apple private key, 지도 API 키, 기상청 키, 관리자 설정 등은 [환경변수 문서](../guides/environment-variables.md)를 따라 기존 운영 값을 보존한다. 이전 `SERVER_PORT`, `SERVER_ADDRESS`, `SPRING_PROFILES_ACTIVE=dev` 같은 인프라 설정은 제거한다.

Firebase 파일 경로와 prod 프로젝트 `jachwi-sunbae-prod`, 날씨·알림·할인·프로모션 스케줄러, Bedrock 모델/리전, OAuth 동작은 유지한다. Firebase JSON은 root가 별도로 안전하게 설치하고 `jachwi`가 읽을 수 있어야 한다. 파일이 없으면 배포가 시작되지 않는다. 긴급 알림 중단은 기존처럼 `WEATHER_NOTIFICATION_ENABLED=false`를 `app.env`에 설정하고 재시작하며, 정상화 후 해당 override를 제거한다.

AWS 자격증명은 EC2 인스턴스 역할을 사용한다. `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `PHOTO_STORAGE_ACCESS_KEY`, `PHOTO_STORAGE_SECRET_KEY`, 로컬 `PHOTO_STORAGE_ENDPOINT`를 운영 파일에 넣지 않는다. Firebase 경로는 유닛의 기존 값을 사용한다.

Flyway 파일, DB 스키마, 회원·매물·사진 데이터 구조는 변경하지 않는다. **실제 기동 시 기존 Flyway가 미적용 마이그레이션을 수행하는 동작은 유지된다.** 최초 기동 전 이전 DB의 데이터·Flyway 이력이 새 RDS에 보존되었는지 확인한다. 배포·롤백 스크립트는 SQL, baseline, repair, 데이터 복구를 실행하지 않는다.

## HTTP 시작과 HTTPS 전환

[Nginx 설정](../../../deploy/nginx/jachwi-sunbae.conf)은 인증서 경로를 참조하지 않는 HTTP 설정이다.

- `www`: root `/var/www/jachwi-sunbae/current`, React Router의 없는 경로는 `index.html`로 폴백한다.
- `api`: `127.0.0.1:8080`으로 프록시하고 클라이언트의 Forwarded 헤더를 덮어쓴다. Spring은 framework forwarded-header 처리를 사용한다.
- 업로드 한도는 `32m`, upstream 읽기/쓰기 제한은 300초다. Spring multipart의 기존 장당 10MB·요청 31MB는 유지한다.
- `/actuator`는 외부에서 제공하지 않는다. health, info, Prometheus는 EC2 localhost에서 확인한다.
- 해시 정적 파일은 1년 immutable, index/version/manifest는 재검증 캐시다. 경계 `.geojson.gz`는 Nginx `gzip_static`으로 제공하며, `.br` 파일도 산출물에 보존하지만 Brotli 모듈을 운영 필수 의존성으로 두지 않는다.

후속 전환 순서:

1. EC2에서 bootstrap·환경 파일 준비·첫 배포를 수행하고, DNS 변경 전 `curl --resolve www.jachwi-sunbae.kr:80:52.79.123.0 http://www.jachwi-sunbae.kr/`로 HTTP 정적 파일을 확인한다. API는 같은 방식으로 API 호스트를 지정한다. 프론트 번들의 API 주소는 HTTPS이므로 전체 브라우저 기능 검증은 인증서 발급 후 수행한다.
2. DNS의 `www`, `api`를 신규 Elastic IP `52.79.123.0`의 A 레코드로 전환한다. 충돌하는 CNAME과 이전 서버를 가리키는 AAAA가 없는지 확인한다. 인스턴스의 현재 IP가 실제 고정 EIP인지도 후속 AWS 작업에서 확인한다.
3. 두 도메인이 새 서버를 가리키고 외부 80 포트에 접근할 수 있을 때 Certbot을 설치·실행한다. AL2023 저장소에 패키지가 없는 오래된 이미지라면 OS 업데이트 계획을 먼저 확인한다.

   ```bash
   sudo dnf install -y certbot python3-certbot-nginx
   sudo certbot --nginx --redirect -d www.jachwi-sunbae.kr -d api.jachwi-sunbae.kr
   sudo nginx -t
   sudo systemctl reload nginx
   sudo certbot renew --dry-run
   ```

4. `sudo systemctl enable --now certbot-renew.timer`로 갱신 timer를 활성화하고 `systemctl list-timers --all | grep certbot`으로 확인한다. 인증서 갱신과 Nginx reload가 되는지 확인한다.
5. 두 HTTPS 도메인, SPA 새로고침, 로그인/OAuth 콜백, 사진 업로드, Bedrock 요청, 지도, 알림을 실제로 확인한다.

Certbot이 인증서를 발급한 뒤 SSL·리다이렉트 블록을 설정한다. 첫 HTTP 기동에는 존재하지 않는 인증서 파일이 필요하지 않다. HTTP-01 갱신을 위해 80 포트 접근을 유지한다. 설치 방법은 [AWS의 AL2023 Certbot 안내](https://repost.aws/articles/ARnkXnIN5GQ-G5GySZTH9P_w/install-certbot-on-amazon-linux-2023-al2023)와 [AL2023 패키지 목록](https://docs.aws.amazon.com/linux/al2023/release-notes/all-packages-AL2023.12.html)을 참고한다.

## GitHub Actions와 Variables

[Release](../../../.github/workflows/release.yml)가 `main` push에서 [Backend CI](../../../.github/workflows/backend-ci.yml), [Frontend CI](../../../.github/workflows/frontend-ci.yml), [Markdown CI](../../../.github/workflows/markdown-format.yml)를 재사용한다. PR은 `main` 대상에서 같은 검사만 실행하며 AWS 인증을 하지 않는다. 필수 검사 이름 `Build`, `Check frontend`, `Check Markdown`을 유지한다. 보호 규칙에서 새 워크플로의 실제 검사 이름을 확인한다.

- Backend: Java 21, Gradle `clean build`로 기존 테스트와 실행 JAR 생성. 기존처럼 인수 테스트는 `testAll`로 별도 실행한다. `SOURCE_COMMIT_ID`를 build-info에 넣는다.
- Frontend: Node 22 (`frontend/.nvmrc`), `npm ci`, lint, format, typecheck, test, production bundle. 공개 변수는 기존 webpack `build-environment.cjs` → `DefinePlugin` → `publicConfig` 경로를 그대로 사용한다.
- 배포 권한은 `contents: read`, `id-token: write`다. GitHub Environment는 사용하지 않아 OIDC `sub`가 main ref 형식으로 유지된다.
- GitHub 태그·Release를 자동 생성하는 기존 job은 제거했다. 같은 제품 버전의 운영 수정도 커밋 SHA로 배포할 수 있다. 태그 운영은 [버전 관리](../../../docs/convention/versioning.md)를 따른다.

| GitHub Variable         | 값                                         |
| ----------------------- | ------------------------------------------ |
| `AWS_ROLE_ARN`          | 후속 생성할 OIDC 배포 역할 ARN (필수)      |
| `AWS_REGION`            | `ap-northeast-2`                           |
| `EC2_INSTANCE_ID`       | `i-00df53f6351bef06b`                      |
| `S3_BUCKET`             | `jachwi-sunbae-prod-370478231524`          |
| `API_BASE_URL`          | `https://api.jachwi-sunbae.kr`             |
| `NAVER_MAP_CLIENT_ID`   | 기존 운영 Naver Maps 공개 Client ID (필수) |
| `POSTHOG_PROJECT_TOKEN` | 기존 PostHog 공개 프로젝트 토큰 (필수)     |
| `POSTHOG_HOST`          | `https://us.i.posthog.com`                 |

`MAP_PROVIDER_MODE=naver`, `ENABLE_MSW=false`는 워크플로에서 고정한다. 운영 빌드는 필수 공개 ID가 비면 실패하며 PR 빌드만 명시적인 테스트 ID를 허용한다. 로컬 검증용 ID로 만든 산출물은 배포하지 않는다. 대상 계정·리전·인스턴스·버킷은 이번 이전 값과 일치하는지 검사한다. 나중에 대상을 바꾸려면 변수와 배포 스크립트의 기본값·검증을 같이 수정한다.

## OIDC와 EC2 IAM 권한

후속 AWS 작업에서 GitHub OIDC 공급자를 등록하고 [신뢰 정책](../../../deploy/iam/github-trust.json), [배포 정책](../../../deploy/iam/github-deploy-policy.json)을 적용한다. 신뢰 조건은 다음과 같다.

```text
aud = sts.amazonaws.com
sub = repo:woowacourse-teams/2026-jachwi-sunbae:ref:refs/heads/main
```

OIDC 역할의 권한:

| 작업                                      | 리소스                                                                             |
| ----------------------------------------- | ---------------------------------------------------------------------------------- |
| `s3:PutObject`, `s3:AbortMultipartUpload` | `arn:aws:s3:::jachwi-sunbae-prod-370478231524/deploy/*`                            |
| `ssm:SendCommand`                         | `arn:aws:ssm:ap-northeast-2::document/AWS-RunShellScript` 및 대상 EC2 인스턴스 ARN |
| `ssm:GetCommandInvocation`                | `*` (해당 API는 리소스 단위 제한을 지원하지 않음)                                  |

GitHub 역할에는 사진 prefix, DB, Firebase 비밀값 접근 권한이 필요하지 않다. `SendCommand`는 대상 EC2에서 root 명령을 실행할 수 있는 강한 권한이므로 main 보호 규칙과 workflow 변경 리뷰가 경계다.

EC2 인스턴스 역할은 별도로 준비한다.

- SSM 관리 노드 통신: `AmazonSSMManagedInstanceCore`에 해당하는 권한, SSM Agent 실행, 외부 HTTPS 또는 필요한 VPC endpoint 연결.
- 배포 다운로드: `s3:GetObject`를 `.../deploy/*`에만 허용한다.
- 기존 사진 기능: `s3:GetObject`, `s3:PutObject`, `s3:DeleteObject`를 `.../jachwi-sunbae/*`에 허용한다. 필요한 경우에만 bucket 목록 권한을 해당 prefix로 제한한다.
- 기존 Bedrock 모델 호출 권한과 모델 접근을 유지한다. global inference profile의 목적지 리전과 foundation model 권한도 실제 사용 모델에 맞춰 확인한다.
- 기존 관리자 CloudWatch 조회를 사용하는 경우 해당 로그 그룹의 조회 권한을 보존한다. 새 EC2 로그는 로컬 파일에 기록되며 CloudWatch 수집은 별도 Agent 설정이 필요하다.
- S3가 고객 관리 KMS 키를 사용하면 업로드 역할의 `kms:GenerateDataKey`/`kms:Decrypt`와 EC2 다운로드 역할의 `kms:Decrypt`를 해당 키에 추가한다. SSE-S3에는 필요 없다.

AWS access key/secret key를 GitHub에 저장하지 않는다. 이 저장소의 JSON은 정책 초안이며 역할을 생성하거나 적용하지 않는다.

## 배포와 복구

산출물은 다음 경로에만 업로드한다.

```text
s3://jachwi-sunbae-prod-370478231524/deploy/{commit-sha}/backend.jar
s3://jachwi-sunbae-prod-370478231524/deploy/{commit-sha}/frontend.tar.gz
```

[ssm-deploy.sh](../../../deploy/ssm-deploy.sh)는 아래 명령을 전송하고 최종 성공·실패까지 기다린다. [SSM 결과 조회의 eventual consistency](https://docs.aws.amazon.com/systems-manager/latest/APIReference/API_GetCommandInvocation.html)를 고려해 최초 `InvocationDoesNotExist`를 재시도한다. 전달 제한은 120초, 원격 실행 제한은 1500초, 조회 대기는 최대 1800초다. 개별 산출물 다운로드는 240초, 신규·복구 health 검증은 각각 300초로 제한한다.

```bash
sudo /opt/jachwi-sunbae/bin/deploy-release.sh <40자리-commit-sha>
```

[deploy-release.sh](../../../deploy/deploy-release.sh)는 중복 실행을 잠그고, EC2 역할로 다운로드한 뒤 새 디렉터리에 준비한다. archive의 경로 탈출·링크·특수 파일을 거절하고 version의 SHA를 확인한다. 단일 `current` 링크를 원자적으로 바꿔 JAR와 프론트가 같은 릴리스를 가리키게 한 다음 서비스를 재시작한다. localhost health `UP`, build-info의 정확한 commit, Nginx가 제공하는 frontend version을 모두 확인해야 성공한다. 운영 파일을 앱 사용자에게 쓰기 가능하게 만들지 않는다.

다운로드·압축 해제 실패는 현재 서비스를 건드리지 않는다. 전환 후 실패는 이전 정상 릴리스 링크를 복원하고 재시작·검증하며, 복구에 성공해도 이번 배포 자체는 실패로 반환한다. 첫 배포 실패는 복구할 이전 릴리스가 없으므로 서비스를 중지한다. 세부 절차는 [롤백](rollback.md)을 따른다.

같은 SHA의 준비된 릴리스는 재사용한다. 공개 빌드 변수 변경은 새 커밋 SHA로 빌드·배포해야 반영된다.

재시작 중 API에는 짧은 중단이 있다. 링크 전환은 원자적이지만 서버 프로세스와 브라우저 요청 전체의 무중단을 보장하지 않는다. 이전 해시 자산은 열린 탭의 지연 로딩을 위해 새 릴리스에도 보존한다. 릴리스와 누적 자산은 자동 삭제하지 않으므로 디스크 사용량을 감시하고 현재·복구 대상과 브라우저 캐시 수명을 고려해 수동 정리한다.

## 후속 AWS 작업 순서

1. 새 RDS에 기존 데이터·Flyway 이력·문자셋을 확인하고 전용 앱 DB 계정을 준비한다. 마스터 계정으로 앱을 실행하지 않는다. 사진 객체는 DB가 참조하는 key와 새 prefix가 맞도록 이전 여부를 확인한다.
2. EC2 역할, GitHub OIDC 역할과 위 정책, S3 비공개 접근·암호화를 설정한다. 기존 Bedrock·CloudWatch 연동 권한도 확인한다.
3. EC2 보안 그룹에 80/443을 열고 8080을 열지 않는다. RDS 3306은 앱 EC2 보안 그룹에서만 허용한다. SSM·S3·외부 API의 outbound 연결을 확인한다.
4. EC2 bootstrap, 기존 비밀값·Firebase 인증 파일 설치, 파일 소유권을 확인한다. 앱의 새 RDS 접속으로 마이그레이션이 실행될 수 있으므로 먼저 DB 백업·이력을 검토한다.
5. GitHub Variables를 등록하고 `main` 보호 규칙과 기본 브랜치 전환을 별도 진행한다. 이 코드 작업에서는 저장소 설정·브랜치 삭제를 하지 않는다. 기존 AWS 파이프라인의 트리거도 별도 중지해 이중 배포를 방지한다.
6. 승인된 실제 배포 시 main 병합으로 첫 배포를 진행한다. DNS 전환과 Certbot 발급·갱신을 수행하고 운영 기능을 확인한다.
7. 프로세스/디스크/메모리/로그 감시, 인증서 갱신, DB 백업, 수동 롤백을 확인한 뒤 이전 인프라 정리를 별도 진행한다.
