# 자취선배

Spring Boot 백엔드, 프론트엔드, React Native 앱 셸을 함께 관리하는 모노레포다.

- `main`에서 작업 브랜치를 분기하고 `main` 대상 PR로 병합한다. `main`에 직접 작업하거나 푸시하지 않는다.
- 커밋 메시지는 `<type>: 변경 내용` 형식의 한국어 Conventional Commits를 사용한다.
- PR 제목은 `[파트][작업 종류] 작업 내용` 형식을 사용한다. 예: `[BE][Feat] 예약 생성 기능을 구현한다`
- 작업 전에 저장소 공통 컨벤션과 해당 파트의 컨벤션을 확인한다.
- Markdown 포맷팅은 저장소 루트의 Prettier 설정과 [Markdown 작성 규칙](docs/convention/markdown-formatting.md)을 따른다.
- Markdown 작성 및 수정 후 저장소 루트에서 `npm run format:docs`를 실행한다.
- PR을 생성하기 전 저장소 루트에서 `npm run format:docs:check`를 실행한다.
- 포맷팅 규칙을 임의로 변경하거나 검사를 생략하지 않는다.
- 포맷팅 후 Git diff를 확인하고 작업과 무관한 변경은 포함하지 않는다.
- 변경 범위에 필요한 테스트와 검사를 실행한다.
- 기능이나 사용법이 바뀌면 관련 문서도 같은 PR에서 수정한다.
- `AGENTS.md`와 `CLAUDE.md`는 같은 내용으로 유지한다.

## 프론트엔드 TypeScript

- 기준과 근거, 런타임 검증 위치는 [TypeScript 사용 기준](frontend/docs/typescript.md)을 따른다.
- 객체 타입은 `type`으로 선언하고, `enum` 대신 문자열 리터럴 유니온과 `as const`를 쓰며, 타입만 가져올 때는 `import type`을 쓴다.
- `any`, non-null 단언(`!`), `@ts-ignore`를 쓰지 않는다. 모르는 값은 `unknown`으로 받아 좁힌다.
- API 응답, 브라우저 저장소, URL, 네이티브 브리지처럼 밖에서 들어온 값에 `as`로 타입을 붙이지 않는다. `unknown`으로 받아 파서나 타입 가드로 검증한다.
- 프론트엔드 코드를 고친 뒤 `frontend`에서 `npm run lint`와 `npm run typecheck`를 실행한다. 규칙을 끄는 주석으로 통과시키지 않는다.
