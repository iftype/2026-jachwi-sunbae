# 브랜치와 커밋

## 브랜치 전략

운영 브랜치는 `main` 하나다. 짧은 작업 브랜치를 `main`에서 분기하고 PR로 되돌린다. `main`에 직접 작업하거나 푸시하지 않는다. main push는 빌드·테스트를 통과한 뒤 운영 배포를 시작한다.

기존 develop 환경과 승격 PR 절차는 제거한다. 이 전환 작업은 최신 main에서 분기한 작업 브랜치에서 진행한다. GitHub 기본 브랜치 변경, 브랜치 삭제, 보호 규칙 변경은 별도 운영 작업이다.

```text
작업 브랜치 ─PR→ main ─빌드·테스트→ 단일 EC2 운영 배포
```

## 브랜치 보호 규칙

main은 PR, 승인 1명 이상, 필수 리뷰 해결과 최신 브랜치 검사를 요구한다. 관리자도 우회하지 않고 강제 푸시를 허용하지 않는다.

- `Build`, `Check frontend`, `Check Markdown`을 필수 상태 검사로 유지한다. 새 재사용 워크플로를 반영한 후 GitHub에서 실제 검사 이름을 확인한다.
- 필수 워크플로에는 경로 필터를 두지 않는다. main 대상 PR에서 검사하며 main push는 Release가 같은 검사를 재사용한 뒤 배포한다.
- `Check visual verdict` 등 기존 추가 검사도 main 보호 규칙에 맞춰 확인한다.
- 프론트엔드 버전·lint·format·typecheck·test·build는 `Check frontend`에서 실행한다. 백엔드는 `Build`, 문서는 `Check Markdown`에서 검사한다.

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
