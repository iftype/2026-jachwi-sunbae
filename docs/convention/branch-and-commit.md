# 브랜치와 커밋

## 브랜치 전략

운영 브랜치는 `main` 하나다. 짧은 작업 브랜치를 `main`에서 분기하고 PR로 되돌린다. `main`에 직접 작업하거나 푸시하지 않는다. main push는 빌드·테스트를 통과한 뒤 운영 배포를 시작한다.

기본 브랜치와 운영 브랜치는 `main`이다. 별도 develop 브랜치·개발 서버·승격 PR은 사용하지 않는다. 2026-12-09 원격 develop의 모든 커밋이 main에 포함되고 고유 커밋·관련 열린 PR·워크플로 의존성이 없음을 재확인한 뒤 develop을 삭제했다.

```text
작업 브랜치 ─PR→ main ─빌드·테스트→ 단일 EC2 운영 배포
```

## 브랜치 보호 규칙

2026-12-09 확인 시 main에는 브랜치 보호 규칙이 없다. 아래는 팀이 지킬 리뷰 절차와 향후 보호 설정 기준이며, 현재 GitHub가 강제하는 설정을 뜻하지 않는다. 이번 정리에서 보호 규칙은 변경하지 않았다.

main 변경은 PR, 승인 1명 이상, 필수 리뷰 해결과 최신 브랜치 검사를 거친다. 관리자도 직접 푸시·강제 푸시하지 않는다. 저장소 Write 권한은 필요한 담당자만 유지하고, 배포 workflow·IAM 정책·배포 스크립트 변경은 권한 있는 팀원이 검토한다. main push는 OIDC 역할로 지정 EC2에서 관리자 SSM 명령을 실행할 수 있으므로 저장소 쓰기 권한이 운영 권한으로 이어진다.

- `Build`, `Check frontend`, `Check Markdown`을 필수 상태 검사로 유지한다. 새 재사용 워크플로를 반영한 후 GitHub에서 실제 검사 이름을 확인한다.
- 필수 워크플로에는 경로 필터를 두지 않는다. 변경이 없는 파트는 job 안에서 판정해 단계만 건너뛰고 검사는 성공으로 남긴다. main 대상 PR에서 검사하며 main push는 Release가 같은 워크플로를 재사용한 뒤 배포한다.
- 프론트엔드는 Release에서 배포 커밋을 병합한 PR의 마지막 커밋이 `Check frontend`를 통과했으면 lint, format, typecheck, test를 다시 돌리지 않고 빌드만 한다. PR을 찾지 못하거나(직접 push) 통과 기록이 없으면 모든 검사를 돌린다.
- `Check visual verdict` 등 기존 추가 검사도 main 보호 규칙에 맞춰 확인한다.
- 프론트엔드 버전·lint·format·typecheck·test·build는 `Frontend CI`의 job으로 나눠 동시에 돌리고, 요약 job `Check frontend`가 결과를 모은다. 백엔드는 `Build`, 문서는 `Check Markdown`에서 검사한다.

## 브랜치 이름

```text
<type>/<issue-number>-<description>
```

예시:

```text
feat/12-create-reservation
fix/24-prevent-duplicate-booking
refactor/31-separate-validation
```

| type       | 용도        |
| ---------- | ----------- |
| `feat`     | 기능 추가   |
| `fix`      | 버그 수정   |
| `refactor` | 구조 개선   |
| `test`     | 테스트 추가 |
| `docs`     | 문서 수정   |
| `chore`    | 설정 변경   |

## 커밋 메시지

커밋 메시지는 Conventional Commits를 사용하며, 타입은 브랜치 이름과 같은 값을 쓴다.

```text
<type>: 변경 내용을 작성한다
```

예시:

```text
feat: 예약 생성 기능을 구현한다
fix: 중복 예약 문제를 수정한다
refactor: 검증 책임을 도메인으로 이동한다
test: 예약 예외 테스트를 추가한다
```

- 커밋 본문이 필요하면 한국어로 간결하게 작성한다.
- `수정`, `피드백 반영`처럼 목적이 드러나지 않는 메시지는 사용하지 않는다.
