# 모니터링

단일 EC2의 Nginx·systemd·애플리케이션 로그와 localhost 메트릭을 사용한다. 기존 ALB·ASG·dev 경보는 새 구조에 적용되지 않는다. 새 계정의 CloudWatch 로그 수집·대시보드·경보 적용 여부는 별도 확인 대상이며 이번 정리에서 생성하거나 적용 완료로 기록하지 않는다.

운영자가 확인할 대상은 EC2 CPU·메모리·디스크, Nginx 5xx/지연, systemd 재시작, RDS 연결, 인증서 갱신이다. 기존 JSON·GC·Thread Dump 형식은 보존한다.

## 관찰 대상

- 가용성: health 상태와 요청 성공 여부
- 오류: 애플리케이션 기동 실패와 HTTP 5xx
- 성능: 요청 지연시간
- 프로세스: 애플리케이션 준비·종료·자동 재시작
- 자원: CPU와 메모리. EC2 기본 메트릭과 `/actuator/prometheus`의 JVM 메트릭을 사용한다

## 원칙

- 알림은 담당자가 행동할 수 있는 조건에만 설정한다.
- 로그에 비밀번호와 토큰을 남기지 않는다. 요청·응답 본문은 실패한 요청에 한해 허용한 필드만 남긴다.
- 관찰하려는 질문과 판단 기준을 수집 전에 정한다.
- 사실로 관찰한 값과 팀의 해석을 구분해 기록한다.

## 애플리케이션 메트릭 (Prometheus)

JVM 메모리·GC, DB 커넥션 풀, 특정 API 중 어디에 병목이 있는지 구분하기 위해 Micrometer Prometheus 레지스트리를 사용한다. prod는 `127.0.0.1:8080`에서 `health`, `info`, `prometheus` Actuator 엔드포인트를 제공한다. Nginx가 외부 `/actuator` 접근을 차단하므로 EC2 내부에서 확인한다. 별도 dev 서버는 없다.

### 주요 메트릭과 PromQL

| 영역     | 질문                     | PromQL                                                                                                                 |
| -------- | ------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| CPU      | 서버 CPU 사용률          | `1 - avg by (instance) (rate(node_cpu_seconds_total{mode="idle"}[1m]))` (Node Exporter)                                |
| CPU      | JVM 프로세스 CPU 사용률  | `process_cpu_usage`                                                                                                    |
| JVM      | Heap 사용량              | `sum(jvm_memory_used_bytes{area="heap"})`                                                                              |
| JVM      | Non-Heap 사용량          | `sum(jvm_memory_used_bytes{area="nonheap"})`                                                                           |
| JVM      | 초당 GC 정지 시간        | `sum(rate(jvm_gc_pause_seconds_sum[1m]))`                                                                              |
| JVM      | 스레드 수                | `jvm_threads_live_threads`                                                                                             |
| HikariCP | 사용 중·대기 커넥션      | `hikaricp_connections_active`, `hikaricp_connections_idle`, `hikaricp_connections_pending`                             |
| HikariCP | 커넥션 획득 시간 초과    | `increase(hikaricp_connections_timeout_total[5m])`                                                                     |
| HTTP     | API별 초당 요청 수       | `sum by (uri) (rate(http_server_requests_seconds_count[1m]))`                                                          |
| HTTP     | 5xx 비율                 | `sum(rate(http_server_requests_seconds_count{status=~"5.."}[1m])) / sum(rate(http_server_requests_seconds_count[1m]))` |
| HTTP     | API별 p95 응답 시간 (초) | `histogram_quantile(0.95, sum by (le, uri) (rate(http_server_requests_seconds_bucket[1m])))`                           |
| HTTP     | API별 p99 응답 시간 (초) | `histogram_quantile(0.99, sum by (le, uri) (rate(http_server_requests_seconds_bucket[1m])))`                           |

HTTP 응답 시간 히스토그램은 켜져 있지 않다. p95·p99 PromQL을 쓰려면 `management.metrics.distribution.percentiles-histogram.http.server.requests`를 켜야 한다.

HTTP `uri` 태그는 실제 값이 아닌 경로 템플릿 (`/api/properties/{propertyId}`)으로 기록된다. 인증 필터에서 401로 끝난 요청은 `UNKNOWN`, 매핑되지 않은 경로의 404는 `/**`로 묶인다. 사용자 ID나 매물 ID별로 시계열이 늘어나지 않는다.

`hikaricp_connections_pending`이 0보다 크게 유지되거나 `hikaricp_connections_timeout_total`이 증가하면 커넥션 풀이 부족하다는 신호다. 같은 시각의 RDS 지표와 함께 확인한다.

## 로그 구성

| 실행 환경       | 출력                  | 용도                              |
| --------------- | --------------------- | --------------------------------- |
| `local`, `test` | 사람이 읽는 콘솔 로그 | 개발과 테스트                     |
| `prod` 프로필   | 콘솔 + ECS JSON 파일  | 운영 EC2와 선택적 CloudWatch 수집 |

운영은 prod 프로필과 `DEPLOYMENT_ENVIRONMENT=prod`를 사용한다.

로그 파일은 다음과 같다.

| 파일                                           | 내용                                | 보존                                                     |
| ---------------------------------------------- | ----------------------------------- | -------------------------------------------------------- |
| `/var/log/jachwi-sunbae/application.log`       | 애플리케이션·요청·예외 JSON         | 10MB 단위, 최대 14일·1GB                                 |
| `/var/log/jachwi-sunbae/service-events.log`    | systemd가 기록한 프로세스 종료 결과 | 종료당 한 줄 누적; CloudWatch 보존은 수집 설정 확인 필요 |
| `/var/log/jachwi-sunbae/gc.log`                | JVM GC·safepoint 기록               | JVM이 5MB마다 순환하며 파일 3개 보관                     |
| `/var/log/jachwi-diagnostics/thread-dumps.log` | 운영자가 수집한 Thread Dump         | logrotate가 2MB마다 순환하며 5개 보존                    |

요청 로그에는 `request_id`, `http_method`, `path`, `status`, `duration_ms`를 기본 필드로 넣는다. 애플리케이션 내부 예외 로그도 같은 `request_id`를 가지므로 요청 완료 로그와 연결할 수 있다.

JWT 인증으로 회원이 확인된 요청은 HTTP 완료 로그에 `member_id`를 추가한다. 응답이 2xx·4xx·5xx인지와 무관하며 인증 실패·공개·관리자 요청에는 추가하지 않는다. 과거 로그의 누락 값은 복원하지 않는다. `/admin`의 CloudWatch 목록·상세에서 회원 ID를 확인하고, PostHog 프론트엔드 오류의 요청 ID로 같은 서버 로그를 조회할 수 있다. [관리자 조회·검증 절차](admin.md)를 참고한다.

서버 예외로 실패한 요청 로그에는 `error_type`과 `message`의 `HTTP request failed: <오류 메시지>`를 기록한다. 따라서 5xx 요청 목록에서 오류 메시지를 바로 확인할 수 있다. 자세한 호출 위치와 원인은 같은 `request_id`의 예외 로그에 있는 `error.stack_trace`를 확인한다. 예외 객체 없이 5xx 상태만 반환된 경우에는 원인 메시지가 없으므로 `HTTP request failed`만 남는다. HTTP 응답에는 내부 오류 메시지 대신 공개 오류 메시지를 사용한다.

4xx 요청 로그의 `message`에는 응답의 공개 오류 메시지를 기록한다. 예를 들어 사진 등록 한도 초과는 `등록할 수 있는 사진 개수를 초과했습니다.`, 인증 실패는 `인증 정보를 확인할 수 없습니다.`로 표시된다. 필드별 검증 사유는 HTTP 오류 응답의 `errors`에서 확인한다. 4xx는 `INFO`, 5xx는 `ERROR` 수준으로 남긴다.

`X-Request-Id`는 서버가 매 요청마다 새로 만들고 응답 헤더로 반환한다. 사용자가 전달한 값을 신뢰해 재사용하지 않는다.

## 새 EC2 적용 점검

`/etc/jachwi-sunbae/app.env`에 `DEPLOYMENT_ENVIRONMENT`와 `LOG_PATH`를 환경에 맞게 추가한다.

초기 설치의 `deploy/bootstrap.sh`이 로그 디렉터리와 `jachwi` 사용자의 쓰기 권한을 만든다. 배포 후 다음을 확인한다.

```bash
sudo systemctl status jachwi-sunbae.service
sudo journalctl -u jachwi-sunbae.service -n 200 --no-pager
sudo tail -n 20 /var/log/jachwi-sunbae/application.log
sudo tail -n 20 /var/log/jachwi-sunbae/service-events.log
```

## CloudWatch Logs 구성 및 재구축

### 1. 권한 확인

새 EC2 instance role에 `CloudWatchAgentServerPolicy`와 동등한 권한이 필요하다. 팀이 role 정책을 바꿀 수 없다면 인프라 담당자에게 다음 권한을 요청한다.

- `logs:CreateLogGroup`
- `logs:CreateLogStream`
- `logs:PutLogEvents`
- `logs:PutRetentionPolicy`
- `logs:DescribeLogGroups`
- `logs:DescribeLogStreams`

권한 범위는 `/jachwi-sunbae/*` 로그 그룹으로 제한한다.

### 2. 로그 그룹 생성

CloudWatch Logs에서 다음 로그 그룹을 만들고 보존 기간을 7일로 설정한다.

| 환경 | 애플리케이션                      | 프로세스 종료                        |
| ---- | --------------------------------- | ------------------------------------ |
| prod | `/jachwi-sunbae/prod/application` | `/jachwi-sunbae/prod/service-events` |

부하 테스트 전후의 로그가 7일보다 오래 필요하면 이슈에 필요한 시각 범위를 기록한 뒤 해당 기간만 보존 기간을 늘린다.

### 3. Agent 설치

세션 관리자로 각 EC2에 접속해 설치한다. Amazon Linux 2023은 패키지 설치를 지원한다.

```bash
sudo yum install -y amazon-cloudwatch-agent
```

### 4. Agent 설정

운영 EC2에서는 `/opt/aws/amazon-cloudwatch-agent/etc/jachwi-sunbae.json`을 다음과 같이 만든다.

```json
{
  "agent": {
    "region": "ap-northeast-2",
    "run_as_user": "root"
  },
  "logs": {
    "logs_collected": {
      "files": {
        "collect_list": [
          {
            "file_path": "/var/log/jachwi-sunbae/application.log",
            "log_group_name": "/jachwi-sunbae/prod/application",
            "log_stream_name": "{instance_id}-application",
            "retention_in_days": 7
          },
          {
            "file_path": "/var/log/jachwi-sunbae/service-events.log",
            "log_group_name": "/jachwi-sunbae/prod/service-events",
            "log_stream_name": "{instance_id}-service-events",
            "retention_in_days": 7
          }
        ]
      }
    }
  }
}
```

설정을 적용하고 상태를 확인한다.

```bash
sudo /opt/aws/amazon-cloudwatch-agent/bin/amazon-cloudwatch-agent-ctl \
  -a fetch-config \
  -m ec2 \
  -s \
  -c file:/opt/aws/amazon-cloudwatch-agent/etc/jachwi-sunbae.json

sudo systemctl status amazon-cloudwatch-agent
sudo tail -n 100 /opt/aws/amazon-cloudwatch-agent/logs/amazon-cloudwatch-agent.log
```

## Logs Insights 조회

### 최근 5xx 요청

```text
fields @timestamp, request_id, http_method, path, status, duration_ms, message, error_type, query_string, request_body
| filter status >= 500
| sort @timestamp desc
| limit 100
```

### 최근 4xx 요청

```text
fields @timestamp, request_id, http_method, path, status, duration_ms, message, query_string, request_body, response_body
| filter status >= 400 and status < 500
| sort @timestamp desc
| limit 100
```

### 요청 ID로 전체 흐름 추적

```text
fields @timestamp, `log.level`, `log.logger`, message, error.message, error.stack_trace, status, duration_ms
| filter request_id = "확인할-요청-ID"
| sort @timestamp asc
```

### 느린 요청

```text
fields @timestamp, request_id, http_method, path, status, duration_ms
| filter duration_ms >= 1000
| sort duration_ms desc
| limit 100
```

### 애플리케이션 재기동

```text
fields @timestamp, event_type, message
| filter event_type in ["application_ready", "application_stopping"]
| sort @timestamp desc
```

`service-events` 로그 그룹에서는 다음 쿼리로 비정상 종료를 확인한다.

```text
fields @timestamp, service_result, exit_code, exit_status
| filter event_type = "service_exit"
| sort @timestamp desc
```

## 로그로 판단하는 장애

| 관찰                                       | 우선 판단                           | 다음 확인                                   |
| ------------------------------------------ | ----------------------------------- | ------------------------------------------- |
| 5xx와 예외 스택이 같은 `request_id`로 존재 | 애플리케이션 처리 실패              | 첫 예외의 `error_type`과 cause              |
| `duration_ms`가 먼저 증가하고 5xx가 뒤따름 | 과부하 또는 하위 의존성 지연        | 같은 시각 EC2 CPU와 RDS 상태                |
| DB 연결 예외가 여러 요청에서 반복          | DB 연결·권한·가용성 문제            | RDS 상태, 보안 그룹, connection pool        |
| `service_result=oom-kill`                  | Linux OOM killer가 프로세스를 종료  | EC2 메모리와 JVM 최대 메모리                |
| `exit_code=killed`, `exit_status=KILL`     | 강제 종료 또는 OOM 가능성           | 같은 시각 커널 로그와 실행한 장애 주입 명령 |
| `application_stopping` 뒤 종료             | SIGTERM 기반 정상 종료              | 배포 또는 운영자 재시작 기록                |
| 종료 이벤트 뒤 `application_ready`         | systemd 자동 재시작 성공            | 두 시각의 차이와 health 응답                |
| 애플리케이션·종료 로그가 동시에 끊김       | 인스턴스·네트워크·Agent 장애 가능성 | EC2 status check와 CloudWatch Agent 상태    |

로그만으로 CPU 고갈, 네트워크 단절, AWS 물리 호스트 장애를 항상 확정할 수는 없다. 로그가 끊긴 경우에는 EC2의 `StatusCheckFailed_System`, `StatusCheckFailed_Instance`, CPU 지표를 함께 확인한다.

## 과거 dev 장애 주입 절차 (이력 보존)

아래 dev 도메인·공유 리소스·장애 주입 명령은 이전 환경의 절차다. 현재 운영에는 별도 dev 서버가 없으며 운영 EC2에 실행하지 않는다. 재검증은 별도로 승인된 격리 환경을 준비한 뒤 수행한다.

prod와 공유하는 RDS·ALB·S3 자체를 중지하거나 보안 그룹을 변경하지 않는다. 먼저 dev에서 영향이 작은 시나리오부터 한 번씩 실행하고 시작·종료 시각을 이슈에 기록한다.

### HTTP 오류와 요청 추적

존재하지 않는 경로와 인증 실패 요청을 보내 `X-Request-Id`, 상태 코드와 요청 로그가 일치하는지 확인한다.

```bash
curl -i https://dev-api.jachwi-sunbae.kr/not-existing
curl -i https://dev-api.jachwi-sunbae.kr/api/properties
```

### 프로세스 비정상 종료와 자동 복구

dev EC2에서만 실행한다.

```bash
STARTED_AT="$(date -u +%FT%TZ)"
sudo systemctl kill --signal=SIGKILL jachwi-sunbae.service
sudo journalctl -u jachwi-sunbae.service --since "${STARTED_AT}" --no-pager
curl -fsS https://dev-api.jachwi-sunbae.kr/actuator/health
```

`service-events.log`에 `exit_status=KILL`이 남고 5초 뒤 서비스가 재시작되어 health가 `UP`이어야 한다.

### 부하 테스트

100만 요청을 즉시 보내지 않는다. 별도 부하 발생기에서 1천, 1만, 10만 순서로 올리며 오류율과 지연시간을 확인한 뒤 다음 단계로 진행한다. 실제 데이터 변경 API, 로그인 API와 공유 RDS를 집중 호출하지 않는다. 최종 100만 요청 시나리오와 도구는 후속 이슈에서 결정한다.

## 자동 복구 범위

아래 CloudWatch Alarm은 추가 운영 구성 시 검토할 절차이며 현재 설정 완료를 의미하지 않는다.

systemd는 EC2 자체가 중지되거나 AWS 호스트에 장애가 발생한 경우 복구할 수 없다. `t4g`는 CloudWatch action based recovery 지원 대상이다. 로그 수집을 확인한 뒤 EC2 콘솔에서 각 인스턴스의 `StatusCheckFailed_System`이 1분 간격으로 2회 실패하면 `Recover this instance`를 실행하는 Alarm을 설정한다. 이 복구는 시스템 status check 장애만 대상으로 하며 애플리케이션 오류나 `StatusCheckFailed_Instance`를 복구하지 않는다.

## 읽기 전용 운영 관리자

`/admin`에서 활성 계정·오늘(KST) 신규 계정·활성 매물과 회원별 개수를 확인하고 기존 CloudWatch·PostHog로 이동한다. 서버 전용 접속 코드를 요청의 Authorization 헤더로 확인한다. 관리자 요청은 본문·쿼리·헤더·예외 원문을 로그에 남기지 않는다. 일반 회원 API 오류의 PostHog `request_id`는 서버 `X-Request-Id`와 동일하다. [설정과 검증 절차](admin.md)를 참고한다.
