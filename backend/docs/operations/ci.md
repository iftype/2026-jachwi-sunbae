# Backend CI

[backend-ci.yml](../../../.github/workflows/backend-ci.yml)은 main 대상 PR, 수동 실행, Release의 재사용 호출에서 실행된다. main push는 Release가 같은 CI를 호출한 뒤 배포한다. develop 배포 트리거와 CodeDeploy 훅은 제거했다.

`Build` 검사 이름을 유지하며 모든 변경에서 검사한다. Java 21과 Gradle Actions 캐시를 사용하고 다음을 수행한다.

1. 셸 문법, 기존 health/commit 검증 테스트, 폐기되는 로컬 AL2023 컨테이너의 배포·롤백 테스트.
2. `SOURCE_COMMIT_ID`를 지정하고 `./gradlew clean build --no-daemon --console=plain` 실행.
3. 실행 가능한 JAR만 `backend.jar`로 업로드. `*-plain.jar`는 제외한다.

기존 Gradle `test` 범위(인수 테스트 제외), ArchUnit, Testcontainers를 유지한다. 인수 테스트를 포함한 별도 검증은 `./gradlew testAll`이다. 테스트 실패를 무시하거나 JAR만 따로 배포하지 않는다.

로컬에서는 다음 명령을 사용한다. 배포 스크립트 테스트의 Docker는 테스트 격리를 위한 도구이며 운영 EC2는 Docker를 사용하지 않는다.

```bash
cd backend
./gradlew clean build
cd ..
bash backend/deploy/tests/validate-test.sh
bash deploy/tests/release-test.sh
```

배포·Variables·IAM·후속 운영 절차는 [단일 EC2 운영 배포](deployment.md)를 따른다.
