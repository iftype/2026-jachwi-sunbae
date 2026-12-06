# Backend CI

[워크플로](../../../.github/workflows/backend-ci.yml)와 [Gradle 초기화 스크립트](../../../.github/gradle/backend-ci.init.gradle)에 정의된 실행 범위, 캐시와 테스트 정책을 설명한다. 설정을 변경하면 이 문서도 함께 수정한다.

## 실행 조건

- `main`, `develop` 대상 PR과 두 브랜치의 push에서 실행한다.
- 수동 실행을 지원한다.
- 같은 워크플로와 ref에 새 실행이 시작되면 진행 중인 이전 실행을 취소한다.
- 검사 이름은 `Build`이며 제한 시간은 10분이다.

변경 경로에 따라 Java·Gradle 준비와 빌드 실행 여부를 결정한다.

| 변경 경로 또는 이벤트                                   | 빌드 실행 |
| ------------------------------------------------------- | --------- |
| `backend/**` 중 아래 문서 경로를 제외한 파일            | 실행      |
| `.github/workflows/backend-ci.yml`, `.github/gradle/**` | 실행      |
| `backend/docs/**`, `backend` 바로 아래 Markdown만 변경  | 생략      |
| 그 밖의 경로만 변경                                     | 생략      |
| 수동 실행                                               | 항상 실행 |

빌드를 생략해도 `Build` 검사는 성공 상태를 보고한다. 문서와 빌드 대상 파일을 함께 변경하면 빌드한다. 파일 이동은 이전 경로의 삭제와 새 경로의 추가로 검사해 소스가 문서 경로로 이동해도 빌드를 생략하지 않는다.

## 빌드 명령

Temurin Java 21을 준비하고 `backend`에서 다음 명령을 실행한다. Gradle 버전은 [Wrapper 설정](../../gradle/wrapper/gradle-wrapper.properties)의 `distributionUrl`을 따른다.

```bash
./gradlew clean build --no-daemon --build-cache --console=plain \
  --init-script ../.github/gradle/backend-ci.init.gradle
```

워크플로는 `CI_GRADLE_BUILD_CACHE`에 `${{ runner.temp }}/backend-gradle-task-cache`를 지정한다. 초기화 스크립트는 이 경로를 Gradle 작업 결과 캐시로 사용한다. 해당 스크립트를 넘기지 않는 로컬 기본 빌드에는 이 정책을 적용하지 않는다.

## 캐시 저장과 복원

`setup-gradle`은 `cache-provider: external`로 실행한다. 캐시 저장과 복원은 별도의 `actions/cache/restore`, `actions/cache/save` 단계에서 수행한다.

| 구분                    | 저장 경로                                             | 저장 내용                                                                                  | 키 구성                                                                      |
| ----------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| 의존성·Gradle 실행 준비 | `GRADLE_USER_HOME/caches`, `GRADLE_USER_HOME/wrapper` | 내려받은 라이브러리·플러그인, 빌드 스크립트 처리 결과, Wrapper가 내려받은 Gradle 배포본 등 | 실행 OS·아키텍처, Java 21, 백엔드 Gradle 설정 해시                           |
| 작업 결과               | `runner.temp/backend-gradle-task-cache`               | 캐시 가능한 작업의 출력. Java 컴파일 결과 등                                               | 실행 OS·아키텍처, Java 21, 백엔드 Gradle 설정·초기화 스크립트 해시, 커밋 SHA |

백엔드 Gradle 설정 해시에는 `backend/**/*.gradle*`, `backend/**/gradle-wrapper.properties`, `backend/**/gradle.properties`, `backend/gradle/**/*.toml`을 사용한다.

- 의존성 캐시는 정확히 일치하는 키를 우선 복원하고, 없으면 같은 실행 환경의 이전 캐시를 복원한다. 기존 `setup-java-...-gradle-...` 키도 복원 후보에 포함한다.
- 기존 캐시와 호환되도록 `setup-gradle`이 설정한 `GRADLE_USER_HOME`의 절대 경로를 사용하며, `caches`, `wrapper` 순서를 유지한다.
- 작업 결과 캐시는 정확한 키, 설정 해시까지 같은 접두어, 실행 환경까지 같은 접두어 순서로 복원한다. 후속 커밋도 이전 커밋의 작업 결과를 사용할 수 있다.
- 빌드 성공 후 동일 저장소 PR과 push·수동 실행은 새 캐시를 저장한다. fork PR은 복원만 한다. 정확한 키가 이미 적중하면 다시 저장하지 않는다.
- PR에서 저장한 캐시는 해당 PR의 후속 커밋과 재실행에서 재사용한다. 다른 PR과 공유하지 않는다. `develop`에서 저장한 캐시는 `develop` 대상 새 PR에서도 복원할 수 있다.
- 캐시가 없어도 필요한 파일을 내려받고 작업을 실행한다.

### Gradle 설정이나 코드가 바뀔 때

GitHub 캐시는 저장된 파일 묶음을 복원한다. 복원한 컴파일 결과를 실제로 사용할지는 Gradle이 작업 구현과 소스·클래스패스 등 입력으로 다시 판단한다. GitHub 캐시 적중만으로 컴파일이나 테스트를 건너뛰지 않는다.

| 변경                                       | 동작                                                                                                                           |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| `build.gradle` 등에서 의존성·플러그인 변경 | 설정 해시가 바뀐다. 이전 캐시를 복원하더라도 새로 필요한 의존성을 내려받고 영향을 받는 작업을 실행한다.                        |
| Wrapper의 Gradle 버전 변경                 | 설정 해시가 바뀐다. 지정한 버전의 배포본이 없으면 내려받는다. 컴파일 결과 재사용 여부는 새 Gradle이 작업별 캐시 키로 판단한다. |
| Java 소스·테스트 변경                      | 의존성 캐시 키는 유지한다. 이전 작업 결과를 복원한 뒤 입력이 바뀐 작업을 실행한다.                                             |
| CI 초기화 스크립트 변경                    | 작업 결과 캐시의 설정 해시가 바뀐다. 이전 캐시 복원 후 재사용 가능한 작업인지 Gradle이 판단한다.                               |

## 테스트 실행과 로그

- `Validate deployment scripts` 단계는 배포 스크립트의 Bash 문법과 `deploy/tests/validate-test.sh`를 검사한다. 서비스·HTTP 명령을 테스트 전용 응답으로 대체하며 실제 배포는 실행하지 않는다.
- `Test` 작업은 결과 캐시와 up-to-date 생략을 비활성화해 매 빌드 실행한다.
- 테스트 JVM 수의 상한은 `min(2, 사용 가능한 프로세서 수)`다. 같은 JVM 안에서 JUnit 스레드 병렬화는 설정하지 않는다.
- 기존 테스트 태그 제외 정책을 유지한다.
- [아키텍처 검사](../conventions/test-convention.md#아키텍처-검사)는 `src/test/java/com/jachwisunbae/architecture`에 두며, CI의 `clean build`가 실행하는 일반 `test` 작업에 포함된다. 새 위반이나 동결 기준선 누락은 `Build`를 실패시킨다.

| 로그                                                          | 확인할 내용                                         |
| ------------------------------------------------------------- | --------------------------------------------------- |
| `CI_TASK :작업명 elapsed_ms=... outcome=...`                  | 작업별 실행 시간과 `EXECUTED`, `FROM-CACHE` 등 결과 |
| `CI_TEST_CONFIG max_parallel_forks=...`                       | 설정된 테스트 JVM 수 상한                           |
| `CI_TEST_SUMMARY task=... tests=... failures=... skipped=...` | 실행한 테스트 수와 실패·건너뛰기 건수               |
