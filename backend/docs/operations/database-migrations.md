# DB 마이그레이션

## 실행 방식과 설정

Spring Boot가 기동 시 Flyway로 미적용 마이그레이션을 실행한다. 로컬·통합 테스트·prod는 같은 SQL을 사용하며,
적용 이력은 각 DB의 `flyway_schema_history`에 저장한다. Compose는 SQL 초기화를 실행하지 않는다.

| 항목      | 현재 설정                                                    |
| --------- | ------------------------------------------------------------ |
| SQL 경로  | `backend/src/main/resources/db/migration`                    |
| 최초 버전 | `V1__initial_schema.sql`: 24개 테이블과 시스템 체크 항목     |
| 기준선    | `baseline-version=1`, `baseline-on-migrate=false`            |
| 검증      | `validate-on-migrate=true`, `validate-migration-naming=true` |
| 보호 설정 | `clean-disabled=true`, `spring.sql.init.mode=never`          |

백엔드는 `JdbcTemplate`을 사용하며 JPA·Hibernate의 `ddl-auto`는 사용하지 않는다.

## 로컬 실행

빈 DB에서는 [로컬 개발 가이드](../guides/local-development.md#4-백엔드-실행)에 따라 앱을 실행하면 V1부터 최신 버전까지 적용되고 이력 테이블이 생성된다.
기존 DB에 Flyway 이력이 없다면 아래 최초 전환이 필요하다.

`local` 프로필에서는 Flyway 실행 후 비어 있는 버스정류장·착한가격업소·CCTV 테이블에만 샘플을 자동 적재한다.
샘플은 `backend/docker/mysql/init`에 있으며 작업 디렉터리는 `backend`여야 한다. prod에서는 적재하지 않는다.

## 기존 DB의 최초 전환

V1의 스키마와 기본 데이터가 이미 있고 Flyway 이력이 없는 DB에만 기준선을 등록한다.
등록 전에 대상 DB·스키마·기본 데이터·백업을 확인한다. 기준선 등록은 실제 스키마를 비교하거나 보정하지 않는다.

최초 기동에만 `SPRING_FLYWAY_BASELINE_ON_MIGRATE=true`를 지정하면 V1을 다시 실행하지 않고 버전 1의 `BASELINE` 이력을 남긴다.
등록 후에는 설정을 제거한다. `.env`나 `/etc/jachwi-sunbae/app.env`에 상시 저장하지 않는다.
Flyway 이력이 없는 기존 DB에 기준선 등록 없이 연결하면 기동이 실패한다.

### 로컬의 기존 볼륨

다른 백엔드 프로세스를 종료한 뒤 `backend`에서 한 번 실행한다.

```bash
set -a
source .env
set +a
SPRING_FLYWAY_BASELINE_ON_MIGRATE=true ./gradlew bootRun
```

등록과 정상 기동을 확인한 뒤 종료한다. 이후에는 `./gradlew bootRun`으로 실행한다.

### 기존 RDS의 최초 기준선 등록

현재 운영 RDS에는 이전한 Flyway 이력을 유지한다. 이미 이력이 있는 DB에 아래 절차를 다시 실행하지 않는다. 이력이 없는 기존 스키마를 처음 편입하는 별도 작업에만 적용하며, 사전 백업과 격리된 복원 DB 검증을 거쳐 DB별로 한 번 수행한다.
각 대상 EC2에서 첫 Flyway 리비전이 배포되기 전에 임시 systemd 설정을 준비한다.

```bash
sudo install -d -m 0755 /etc/systemd/system/jachwi-sunbae.service.d
sudoedit /etc/systemd/system/jachwi-sunbae.service.d/flyway-baseline.conf
```

새 파일에 다음 두 줄을 저장한다. 같은 이름의 설정이 이미 있으면 덮어쓰지 않고 기존 내용을 먼저 확인한다.

```ini
[Service]
Environment=SPRING_FLYWAY_BASELINE_ON_MIGRATE=true
```

```bash
sudo systemctl daemon-reload
```

해당 환경에 첫 Flyway 리비전을 배포하고 health가 `UP`인지 확인한다.
대상 DB에서 다음 조회 결과가 버전 `1`, 유형 `BASELINE`, 성공 `1`인지 확인한다.

```sql
SELECT version, type, success
FROM flyway_schema_history
ORDER BY installed_rank;
```

등록 후 임시 설정을 제거하고 재시작한다. 설정 추가·제거에는 코드 변경이나 별도 PR이 필요 없다.

```bash
sudo rm /etc/systemd/system/jachwi-sunbae.service.d/flyway-baseline.conf
sudo systemctl daemon-reload
sudo systemctl restart jachwi-sunbae.service
```

빈 DB에서는 V1이 실제 실행되므로 이력 유형이 `SQL`이다.

## 이후 변경 SQL 작성

파일명은 `V<버전>__<설명>.sql` 형식이며 밑줄 두 개를 사용한다.

- 버전이 겹치지 않도록 적용 순서를 조율한다. DB 변경이 없으면 새 SQL을 만들지 않는다.
- 적용된 V1과 이후 SQL은 수정·이동·삭제하지 않고 다음 버전을 추가한다.
- `CREATE TABLE IF NOT EXISTS`로 기존 테이블의 컬럼 변경을 대신하지 않는다. 필요한 `ALTER TABLE`을 명시한다.
- 기능 코드·SQL·테스트를 같은 PR에 포함하고 로컬·CI에서 확인한 파일을 그대로 prod에 배포한다.
- 앱 계정 또는 별도 Flyway 계정에는 해당 변경을 수행할 DDL 권한이 필요하다.
- 주변 시설·교통·월세 대량 참조 데이터는 별도 적재 도구로 관리한다. 로컬 샘플은 `local` 프로필의 초기화 설정에서 적재하며 버전 마이그레이션에 포함하지 않는다.
- `clean`은 비활성화되어 있다. 이력이나 체크섬 불일치가 나면 원인을 확인하고 임의의 `repair`로 덮지 않는다.

Flyway의 `validate`는 적용 파일과 이력의 체크섬 등을 확인한다. 수동 변경으로 생긴 DB 스키마 차이 전체를 자동 검출하는 기능은 아니다.
SQL 변경 시 관련 테스트와 `backend`의 `./gradlew testAll --no-daemon`을 실행한다.
실패한 마이그레이션과 코드 롤백은 [롤백 절차](rollback.md#데이터베이스-변경이-포함된-롤백)를 따른다.

## RDS 백업과 복원

운영 DB는 `jachwi-sunbae-prod-db`, MySQL 8.4.13, `db.t4g.micro`다. 실제 자동 백업 보존 기간·최근 백업 성공·`LatestRestorableTime`은 운영 담당자가 RDS에서 확인하고 기록한다. 이번 문서 정리에서는 백업 설정·복원 성공을 실측하지 않았다.

1. 스키마 변경 전 수동 스냅샷을 생성하는 승인된 작업을 계획하고 `available` 상태와 생성 시각을 확인한다. 자동 백업의 보존 기간과 필요한 복구 시점을 함께 확인한다.
2. 장애 시 쓰기 중단 여부, 허용 가능한 데이터 손실 시점, 복원 대상 스냅샷/PITR 시점을 결정한다. [스냅샷 복원](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_RestoreFromSnapshot.html)과 [시점 복원](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_PIT.html)은 새 DB 인스턴스를 만든다. 기존 운영 DB를 덮어쓰지 않는다.
3. 복원 DB의 비공개 네트워크·보안 그룹·파라미터·암호화·전용 앱 계정, 데이터 개수·주요 관계와 `flyway_schema_history`를 확인한다. 이전 JAR와 복원 DB의 스키마가 호환되는지 격리된 환경에서 검증한다.
4. 승인된 복구 시 새 endpoint를 `app.env`의 `DB_HOST`에 반영하고 서비스를 재시작한 뒤 health·로그인·매물·사진 참조를 확인한다. DB 복원은 S3 사진 객체를 되돌리지 않으므로 DB의 객체 key와 S3 실제 객체 일치 여부를 별도로 확인한다.
5. 복구 결과와 중단 구간·데이터 손실 범위를 기록하고 원본 DB와 복구 증빙을 보존한다. 확인 없이 기존 DB·스냅샷·사진을 삭제하지 않는다.

DB 복원은 [애플리케이션 롤백](rollback.md)과 별도 운영 작업이다. 배포 스크립트는 백업 생성·DB 복원·Flyway undo 또는 repair를 자동 실행하지 않는다.
