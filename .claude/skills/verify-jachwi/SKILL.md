---
name: verify-jachwi
description: 자취선배 웹 프론트를 로컬에서 띄워 사용자처럼 구동하고 증거를 남기며, 실행되는 프론트 코드가 바뀐 PR(리팩터링 포함)의 화면 전후 판정을 한다. 갈 수 있는 화면인지 먼저 확인하고, MSW 목과 고정 응답 시간으로 기준 스크린샷과 사용자 기준 순간을 전후로 재서 verdict.md를 남긴다. 동네 찾기, 지도, 매물 상세와 사진, 체크리스트, 거리 메모, 방 비교, 저렴한 한 끼, 마이와 날씨, 주소 검색, 위치 선택, 인증 동작 증명(데스크탑과 iPhone), 화면 변경, 로딩 성능, 리팩터링 PR의 증거가 필요할 때 쓴다.
---

# verify-jachwi

자취선배 프론트를 실제로 띄워 사용자 경로로 구동하고 증거를 남기는 검증 스킬이다. 기능별 레시피는 [features/README.md](features/README.md)에서 시작한다. 운영 사이트(jachwi-sunbae.kr)는 쓰지 않는다.

## 언제 도는가와 통과 기준

- 도는 경우는 `frontend/scripts/visual-scope.mjs`가 정한다. 규칙은 그 파일 한 곳에만 있고 여기에 옮겨 적지 않는다. "UI를 바꾸려는 PR"이 아니라 "실행되는 프론트 코드가 바뀐 PR"이 대상이라 리팩터링도 들어간다.
- 판정은 CI가 한다. 사람이나 PR 작성자가 재서 본문에 적지 않는다. 아래 "CI 자동 판정"을 본다. `npm run verify:pr`은 PR 전에 판정 대상인지와 볼 화면만 알려 준다.
- 판정 기준: 사용자가 기다리는 순간(첫 매물 카드, 결과 목록 등)이 정한다. 지도 배경이나 LCP 같은 보조 지표만으로 판정하지 않는다. `나빠짐`이면 실패다. 제목이 `[Refactor]`면 `판정 불가(흔들림 큼)`와 `판정 못 함`도 실패이고, `좋아짐`은 통과하되 PR 댓글에 "리팩터링인데 빨라짐(성능 변화가 섞임)"으로 알린다(`visual-scope.mjs`의 `checkVerdict`, `checkVerdictNotes`). 사용자 기준 순간이 좋아지지 않았으면 PR 본문에 "개선"이라고 쓰지 않는다.
- 로컬에서 남는 일은 두 가지다. 의도적으로 모양을 바꾸는 UI PR의 같은 시각 나란히 보기(아래 "사람이 보는 증거")와, CI 판정이 이상할 때 같은 스크립트로 다시 재 보는 것(아래 "전후 판정").

## CI 자동 판정

`.github/workflows/visual-verdict.yml`(잡 이름 `Check visual verdict`)이 PR마다 돈다. 숫자는 스크립트가 내고 LLM은 쓰지 않는다.

1. `visual-scope.mjs --json`으로 범위를 정한다. 범위 밖이면 여기서 통과한다(1분 안).
2. 전(main과의 머지 기준 커밋)과 후(그 실행의 head 커밋)를 따로 꺼내 운영 빌드한다(`.github/actions/visual-verdict`). 두 빌드는 병렬이고 전 빌드는 커밋으로 캐시한다. 커밋을 더 올리면 그 커밋으로 다시 잰다.
3. `serve.mjs --api mock --delay 300`으로 띄우고, 네이버 지도 SDK 주소는 `map-sdk-stub.mjs`로 돌린다. 레포 시크릿에 지도 키가 없어서다. 목은 실제 SDK의 전송 크기만큼만 받고 `naver.maps`를 만들지 않으니 지도는 뜨지 않는다. 그래서 CI는 지도와 무관한 순간만 잰다(`screens.mjs`의 `moment`).
4. `ci-verdict.mjs`가 영향 화면 중 `screens.mjs` 순서로 가장 앞선 하나를 `measure.mjs`(데스크탑, 보통 4G, CPU 4배, 전후 번갈아 각 5회)로 재고 `compare.mjs`로 같은 시각 전후를 붙인다. 결과(`verdict.md`, `runs.jsonl`, `shots`, `side`)는 아티팩트 `visual-verdict`로, 요약은 PR 댓글 `화면 판정 (CI 자동)` 하나로 올리고 실행마다 고친다.
5. 화면 전부는 `visual-verdict-full.yml`만 잰다. 주 1회와 수동 실행(workflow_dispatch)으로 main 대 main을 돌려 순간이 정해진 화면 전부와 러너의 흩어짐을 본다. 같은 코드라 `같음`이어야 한다. PR 이벤트로는 돌지 않는다(라벨 없음).
6. `Check visual verdict`는 main 대상 PR 검사다. 현재 main 보호 규칙은 미설정이며 팀은 병합 전에 이 검사 결과를 확인한다. 백엔드만, 문서만 바뀐 PR에도 결과가 남아야 해서 `visual-verdict.yml`에 paths 필터를 두지 않고, 범위 밖이면 잡 안에서 바로 성공한다. 잡 이름과 paths 필터 없음은 `frontend/test/scripts/visual-scope.test.ts`가 검사한다.

- 문턱: 차이가 `max(흩어짐 x 배수, 최소 차이)` 이하면 `같음`이다. CI는 배수 1, 최소 차이 0.1초다(워크플로 입력). CI에서 develop 대 develop을 5번 돌렸을 때 중앙값 차이는 0.03초 안, 흩어짐은 0.07초 안이었고, #784는 +0.27초로 나빠짐이었다. 측정 전 양쪽을 한 번씩 열어 버리는 데우기가 있다(없으면 첫 회차가 0.3~0.6초 튀었다). 로컬 기본은 배수 1, 최소 차이 0이다.
- 경계면 더 재기: 차이의 크기가 문턱의 70%에서 130% 안이면 바로 판정하지 않고 전후 번갈아 5회 더(`--extra-runs`, 합계 10회씩) 재서 합친 회차로 흩어짐, 문턱, 판정을 다시 낸다. 더 재기는 한 번만 한다. 같은 빌드도 0.05초쯤 흔들려 문턱 근처 결과는 다시 재면 뒤집힐 수 있어서다(#808은 차이 0.105초로 문턱 0.10초를 0.005초 넘었다). PR 댓글과 `verdict.md`에 "경계라 N회 더 잼"과 처음 값, 합친 값이 함께 남는다. CI에서 한 번 여는 데 약 4.3초라 더 재면 약 45초가 늘고, 판정 잡 전체는 길어도 3분 30초 안이다.
- 영향 라우트에 순간이 정해진 화면이 없으면 `잴 화면 없음`으로 통과하고 댓글에 그렇게 적는다. 새 화면이 생기면 `screens.mjs`에 순간을 더한다. 순간 요소의 선택자가 후에서 사라지면 "못 본 회차"가 늘어 `나빠짐`이 된다. 일부러 바꾼 것이면 같은 PR에서 `screens.mjs`를 고친다.

## 안드로이드 웹뷰 보정(주 1회)

PR 판정은 데스크탑 Chromium에 CPU 4배 제한을 건 흉내 값이다. `.github/workflows/android-webview-calibration.yml`이 매주 월요일 0:00 KST에 같은 운영 빌드를 안드로이드 에뮬레이터의 크롬과 앱 웹뷰 셸에서 재고, 앱 웹뷰의 시나리오 여섯(빈 캐시 첫 방문, 재방문, 방 등록, 위치 응답 지연, 위치 거부 뒤 등록, 저장 실패 뒤 초기화)을 이력과 견준다. 이상이 의심되면 같은 러너에서 이전 커밋과 다시 재서 확인하고, 확인된 것만 이슈 후보로 남긴다. 게시는 소유자 환경에서 `perf-issue.mjs`로 한다.

시나리오, 이력, 판정, 이슈 게시, 운영 설정은 [안드로이드 앱 웹뷰 정기 측정](../../../frontend/docs/android-webview-calibration.md)에 있다.

- 첫 결과(2026-11-26, [실행](https://github.com/woowacourse-teams/2026-jachwi-sunbae/actions/runs/45774264324)): 웹뷰 첫 방문 3.40초, 재방문 2.96초(받은 바이트 약 5KB), 방 등록 0.97초. 같은 실행의 CI 흉내는 2.57초, 에뮬레이터 크롬은 4.62초였다. 실행마다 에뮬레이터 값이 크게 흔들려(앞선 실행의 웹뷰 첫 방문은 5.97초) 이력의 최근 4회와 견줘 읽는다.

## 사람이 보는 증거: 같은 시각 나란히 보기

숫자가 `같음`이어도, 모양을 일부러 바꾸는 UI PR은 같은 시각 전후 프레임이 의도대로 바뀌었는지 눈으로 봐야 한다. 이 일은 PR 작성자(사람이나 그 작업을 한 에이전트 세션)가 하지 않는다. 코드 맥락이 없는 별도 에이전트를 새 세션으로 띄워 이 스킬로 보게 한다.

- 그 에이전트에게는 PR 주소와 "무엇이 바뀌어야 하는지" 한 줄만 준다. 바뀐 코드, 작성자의 설명, 판정 결과를 미리 주지 않는다.
- 그 에이전트가 하는 일:
  1. PR 댓글 `화면 판정 (CI 자동)`의 실행 링크에서 아티팩트를 받는다: `gh run download <실행 번호> -n visual-verdict -D qa/runs/verify-jachwi/pr-<번호>`.
  2. `<화면>/side/<N>s.side.png`(왼쪽 전, 가운데 후, 오른쪽 다른 픽셀)를 시각마다 직접 연다.
  3. 시각마다 전에만 보이는 것, 후에만 보이는 것, 늦게 뜨는 요소를 적는다. 의도한 변화와 그 밖의 변화(깨진 배치, 사라진 요소, 늦어진 요소)를 나눈다.
  4. 결과를 PR 리뷰 댓글로 남긴다. 의도 밖 변화가 있으면 "변경 요청"으로 남긴다.
- 영향 화면이 CI가 잰 하나보다 많으면 나머지는 로컬에서 같은 스크립트(`measure.mjs --screen <화면>`, 아래 "전후 판정")로 재서 본다.

## 녹화와 검증 전에: 갈 수 있는 화면인가

```sh
cd frontend && node scripts/reachable-routes.mjs --check /explore/nearby
```

- 녹화, 스크린샷, 성능 기록, 전후 판정을 하기 전에 대상 주소마다 돌린다. 1로 끝나면 "갈 수 없는 화면이라 증거로 쓰지 않는다"고 적고 멈춘다. 사용자가 실제로 들어오는 화면에서 다시 찍거나, 그 화면으로 오는 링크부터 만든다.
- 전체 목록은 `npm run routes:reachable`이다. 라우터 정의와 앱 안 링크(Link, navigate, 하단 탭 등)를 읽어 만든다. 밖에서만 들어오는 화면(`/explore`, `/landing` 등)은 이유와 함께 예외로 들어 있다.
- 알고 남겨 둔 갈 수 없는 라우트(`knownUnreachable`)는 줄기만 한다. 새로 생긴 갈 수 없는 라우트는 `test/scripts/reachable-routes.test.ts`가 CI에서 잡는다.

## 화면별 기준 스크린샷

MSW 목 데이터와 고정 응답 시간으로 운영 빌드를 띄워, 갈 수 있는 주요 화면마다 데스크탑(1440x900)과 휴대폰(390x844) 폭으로 찍는다. 기준 이미지는 레포에 커밋하지 않는다(`qa/runs/`는 git 제외). 찍는 방법과 비교 방법만 여기 둔다.

```sh
S=.claude/skills/verify-jachwi/scripts
$S/build-variant.sh before origin/main 4301      # 비교할 커밋을 따로 꺼내 운영 빌드
$S/build-variant.sh after HEAD 4302
node $S/serve.mjs --dist "${TMPDIR:-/tmp}/verify-jachwi-variants/before/frontend/dist" --port 4301 --api mock --delay 300 &
node $S/serve.mjs --dist "${TMPDIR:-/tmp}/verify-jachwi-variants/after/frontend/dist" --port 4302 --api mock --delay 300 &
node $S/baseline.mjs --base http://localhost:4301 --out qa/runs/verify-jachwi/<이름>/baseline-before
node $S/baseline.mjs --base http://localhost:4302 --out qa/runs/verify-jachwi/<이름>/baseline-after
node $S/compare.mjs qa/runs/verify-jachwi/<이름>/baseline-before qa/runs/verify-jachwi/<이름>/baseline-after qa/runs/verify-jachwi/<이름>/baseline-side
```

- `serve.mjs --api mock`은 레포의 MSW 핸들러(`frontend/src/app/mocks/handlers`)를 Node에서 돌려 모든 `/api` 응답을 `--delay` ms 뒤에 준다. 서비스 워커가 아니라 진짜 HTTP 응답이라 회선 제한이 API에도 걸리고, 전과 후가 같은 데이터를 받는다. `--api dev`(와 `VERIFY_ALLOW_DEV_API=1`)는 dev API로 중계하는 모드이고 dev 서버에 기록이 남는다.
- 운영 빌드는 늘 실제 네이버 지도라 `frontend/.env.local`에 지도 키가 있어야 한다. `build-variant.sh`가 이 파일을 복사한다(커밋하지 않는다).
- 화면 목록은 `screens.mjs`의 `SCREENS`다(CI 판정과 같이 쓴다). 찍기 전에 `reachable-routes`로 확인해 갈 수 없는 화면은 빼고 `screens.md`에 그렇게 적는다. 판정 범위를 좁힐 때는 `--only`에 `npm run verify:pr`이 낸 라우트를 쉼표로 준다.
- 비교: `compare.mjs`가 화면마다 다른 픽셀 비율(채널 차이 24 초과)과 전, 후, 다른 픽셀을 나란히 붙인 `<화면>.side.png`를 만든다. 같은 빌드를 두 번 찍어도 지도 타일과 랜딩 영상 때문에 몇 % 다를 수 있다. 비율이 0이 아닌 화면은 `side.png`를 직접 열어 무엇이 다른지 적는다.
- 목에 핸들러가 없는 요청(예: 관리자 `/api/admin/...` 501)은 `screens.md`에 오류로 남는다. 전과 후가 같으면 판정에 쓰지 않는다.

## 전후 판정(로컬)

1. 사용자가 기다리는 순간을 먼저 정한다. 홈은 첫 매물 카드(`--moment card`), 다른 화면은 결과 목록처럼 사용자가 기다리는 요소의 CSS 선택자(`--selector`)다. 지도 배경, LCP는 보조 지표다. 지도 위 마커나 경계 도형은 아래 "지도 순간"으로 잰다.
2. 위 `build-variant.sh`와 `serve.mjs`로 전과 후를 띄운다(전은 `origin/main`, 후는 PR 머리).
3. 잰다. 전후를 번갈아(전 후, 후 전, 전 후 ...) 각 3회 이상(기본 5회), 빈 캐시 첫 방문이다. 번갈아 재야 회선이나 CDN이 중간에 느려져도 양쪽에 같이 걸린다. `--order blocked`(전을 다 잰 뒤 후)는 흩어짐을 견주는 시험에만 쓴다. 회선 기본은 보통 4G(`fast4g`: 지연 70ms, 내려받기 9Mbps, CPU 4배)다.

   ```sh
   node $S/measure.mjs --before http://localhost:4301 --after http://localhost:4302 \
     --path / --moment card --runs 5 --net fast4g --viewport mobile --out qa/runs/verify-jachwi/<이름>/verdict
   ```

4. `verdict.md` 초안이 나온다. 중앙값 차이와 흩어짐(전, 후 각각의 최대 - 최소 중 큰 값)을 적고, 차이가 흩어짐 이하면 `같음`이다. 순간을 못 본 회차가 후에서 늘거나 콘솔 오류, 실패한 요청(4xx, 5xx, 끊김)이 후에서 늘면 `나빠짐`이다.
5. 같은 시각 스크린샷(기본 2, 4, 6, 8초. 순간이 그 사이면 `--shots 2,3,4,6,8`)을 나란히 붙여 직접 연다. 스크린샷은 시간을 재는 회차와 따로 한 번 더 열어 찍는다.

   ```sh
   node $S/compare.mjs qa/runs/verify-jachwi/<이름>/verdict/shots/before qa/runs/verify-jachwi/<이름>/verdict/shots/after qa/runs/verify-jachwi/<이름>/verdict/side
   ```

   `side/<N>s.side.png`를 보고 `verdict.md`의 표에 시각마다 늦게 뜨는 요소를 적는다.

6. 로컬 판정은 CI 판정이 이상할 때 다시 재 보는 용도다. PR 본문에는 판정을 손으로 적지 않고 CI 댓글을 가리킨다. CI와 같게 재려면 `--screen <화면 이름> --viewport desktop --map-sdk stub`을 주고 `map-sdk-stub.mjs --port 4443`을 띄운다. 키가 있으면 `--map-sdk real`(기본)로 실제 타일을 받아 아래 "지도 순간과 실제 타일 흔들림"대로 잰다.
7. 끝나면 `serve.mjs` 프로세스를 끄고 `git worktree remove --force "${TMPDIR:-/tmp}/verify-jachwi-variants/<이름>"`로 빌드 폴더를 지운다.

### 지도 순간과 실제 타일 흔들림

네이버 지도 타일과 SDK는 받을 때마다 속도가 달라 우리 코드와 무관하게 판정을 흔든다. 그래서 지도 화면은 "타일이 다 그려진 시각"을 쓰지 않는다.

- `--moment map-overlay`: 앱이 남기는 User Timing(`frontend/src/features/map/lib/mapTiming.ts`)으로 지도 SDK 준비(`jachwi:map-sdk-ready`, SDK 완료 콜백)부터 우리 오버레이가 지도에 붙은 시각(`jachwi:map-overlay-attached`, 마커 `OverlayView`의 첫 `draw`나 경계 `Polygon` 생성)까지를 잰다. `--screen`과 같이 줄 수 있다. 지도 SDK 내부는 건드리지 않는다.
- SDK 준비까지 걸린 시간(`sdkReady`)은 `verdict.md`에 "지도 SDK 준비(참고, 판정에 안 씀)"로 따로 적는다. 우리 코드가 SDK 받기를 늦추는 변경은 이 줄로만 보이니 크게 벌어졌으면 직접 본다.
- 첫 매물 카드처럼 지도와 무관한 순간은 지금처럼 선택자로 잰다.
- 실제 SDK(`--map-sdk real`)로 잴 때는 흩어짐 상한(`--max-spread`, 기본 0.25초)이 있다. 넘으면 `판정 불가(흔들림 큼)`로 내고 `같음`으로 뭉개지 않는다. `verdict.md`의 "다시 재기"대로 `--runs`를 늘려 다시 잰다. 지도 목(`stub`, CI)은 상한이 꺼져 있다.
- 타일 응답을 녹화해 다시 쓰는 방식은 이용 약관 문제로 레포에 넣지 않는다.
- 두 빌드 모두 `mapTiming.ts`가 들어간 커밋이어야 지도 순간이 잡힌다. 그 전 커밋은 순간을 못 봐 `판정 못 함`이 된다.

드라이버는 `qa/`의 Playwright다(`cd qa && npm ci`). Playwright 브라우저가 없으면 `npx playwright install chromium`을 하거나 `CHROME_PATH`에 Chrome 경로를 준다.

## API 모드: 기본은 mock

현재 별도 dev 서버는 없다. 아래 dev API 모드와 Launch의 dev 명령은 이전 환경의 기능 설명이며 현재 실행하지 않는다. 검증은 mock 또는 도구가 지원하는 로컬/격리 대상으로 수행한다. 운영 API로 바꾸어 실행하지 않는다. 이번 정리는 가이드만 갱신하며 API 모드 스크립트의 동작은 변경하지 않는다.

기능 검증의 기본 경로는 mock(MSW)이다. dev 서버에는 아무것도 남지 않고 전과 후가 같은 데이터를 받는다. 스크립트(`launch.sh`, `doctor.sh`, `serve.mjs`)는 옵션 없이 부르면 mock으로 돈다.

| 모드       | 켜는 법                                                  | 남는 것                                   |
| ---------- | -------------------------------------------------------- | ----------------------------------------- |
| mock(기본) | 옵션 없음                                                | 없음. `/api`를 레포의 MSW 핸들러가 답한다 |
| dev API    | `--api dev`와 환경 변수 `VERIFY_ALLOW_DEV_API=1`을 둘 다 | dev 서버에 익명 회원과 기록이 남는다      |

- dev API 모드는 실제 서버 동작을 꼭 봐야 할 때만 쓴다(예: 백엔드 응답 모양, 인증, 저장 뒤 새로고침). 화면 흐름, 목록, 전후 판정은 mock으로 본다.
- `--api dev`만 주거나 환경 변수만 주면 스크립트가 바로 실패하고 이유를 출력한다. 규칙은 `scripts/api-mode.mjs`에 한 곳이고 `frontend/test/scripts/api-mode.test.ts`가 고정한다.
- mock에 핸들러가 없는 요청은 501이다. 그 요청이 검증 대상이면 핸들러를 먼저 더하거나, 정말 실제 서버가 필요하면 dev API 모드로 옮기고 `result.md`에 이유를 적는다.

## Launch

```sh
.claude/skills/verify-jachwi/scripts/launch.sh 3217
```

- 레포 루트의 `frontend`에서 `npm run dev:mock`을 `PORT=3217`로 띄운다. `/api`는 MSW가 답한다.
- dev API로 붙이려면(dev 서버에 익명 회원과 기록이 남는다) `VERIFY_ALLOW_DEV_API=1 launch.sh 3217 --api dev`로 부른다. 이때 `npm run dev`를 `DEV_API_PROXY_TARGET=https://dev-api.jachwi-sunbae.kr`로 띄운다. `/api`만 dev API로 중계되고 Origin 헤더는 제거된다. 직접 부르면 dev API의 CORS에 막힌다.
- `frontend/node_modules`가 없으면 `npm ci`를 먼저 한다. Node 22.23.x가 기준이고 22.22 에서도 돌아간다(경고만).
- 준비됨은 로그의 `compiled successfully`다. 이어서 doctor가 익명 로그인까지 확인한다.
- 포트가 이미 쓰이면 스크립트가 실패한다. 3100과 3000은 다른 작업 서버가 잡고 있을 수 있으니 죽이지 말고 포트를 옮긴다. 다른 앱이 포트를 잡으면 API 호출이 HTML을 받는다.
- 네이버 지도 키(`NAVER_MAP_CLIENT_ID`)는 `frontend/.env.local`에 있다(`MAP_PROVIDER_MODE=naver`). 이 파일은 커밋하지 않는다. 키가 없으면 지도는 `DEMO MAP`(구역 경계 시안)이다. DEMO에서 검증되는 것은 흐름, 목록, 네트워크 호출이고, 실제 지도 타일과 마커 모양은 키가 있어야 본다. 스냅샷에 `NAVER` 링크가 보이면 실제 지도다. 실제 지도에는 `구역 경계 시안` 같은 클릭 대상이 없어 주소 검색이나 좌표 클릭([지도](features/map.md))으로 조작한다.
- 상태 폴더 `${TMPDIR:-/tmp}/verify-jachwi-<포트>/`에 pid와 `dev.log`를 둔다.

## Auth

`/login`은 없다(`/`로 리다이렉트). 앱은 처음 열면 `POST /api/auth/login`으로 익명 회원을 자동 생성한다(mock에서는 MSW가 답해 아무것도 남지 않는다). 브라우저 컨텍스트마다 새 익명 회원이고, 새 회원에게는 샘플 매물 `(미리보기) 코엑스 근처`(`/properties/-1`)가 보인다. 기존 qa 픽스처(`qa/src/member.ts`의 `/login` 닉네임 폼)는 깨져 있으니 쓰지 않는다. 동네 찾기(`/explore`)는 공개 화면이지만 접속하면 같은 익명 로그인이 일어난다. dev API 모드에서는 이 검증이 dev DB에 익명 회원을 만든다. 매물과 메모를 저장하는 레시피는 그 회원 안에서만 쓴다.

## Doctor

```sh
.claude/skills/verify-jachwi/scripts/doctor.sh 3217
```

읽기 전용. 기본(mock)은 우리가 띄운 프로세스인지와 프론트 200만 보고 dev API를 부르지 않는다. `VERIFY_ALLOW_DEV_API=1 doctor.sh 3217 --api dev`일 때만 dev API 커밋과 프록시 경유 익명 로그인 200을 더 본다(이 로그인은 dev 서버에 회원을 만든다). 하나라도 FAIL이면 구동하지 말고 원인부터 고친다.

## Drive

기본 드라이버는 Chrome DevTools MCP(`chrome-devtools`, headless Chrome for Testing, 1440x900)다.

1. `new_page`로 `http://localhost:3217/<경로>`를 연다. 이 MCP는 탭을 계속 쓰니 `list_pages`로 pageId를 확인한다.
2. `take_snapshot`으로 uid를 얻고 `click`, `fill`, `wait_for`로 조작한다. uid는 스냅샷마다 바뀌니 직전 스냅샷만 쓴다.
3. `isolatedContext`를 주면 새 익명 회원이다. 기능마다 컨텍스트 이름을 다르게 준다. 동네 찾기 스냅샷은 동네 수백 개를 나열한다. 결과 화면 스냅샷은 반드시 `filePath`로 파일에 저장하고 `grep`으로 본다. 그냥 받으면 컨텍스트를 채운다.
4. 사용 가이드 튜토리얼이 떠 있으면 `끝내기`를 눌러 닫는다.
5. 지도 빈 곳 클릭은 MCP `click`이 못 한다. `evaluate_script`로 좌표의 요소에 포인터와 마우스 이벤트를 디스패치한다(스니펫은 [지도](features/map.md)).
6. 휴대폰 화면은 `resize_page`나 `emulate`로 맞춘다. 데스크탑과 휴대폰은 다른 컴포넌트(`desktop/`, `mobile/`)다.
7. 선택자는 ARIA 이름이 기준이다(`이 조건으로 동네 찾기`, `지도 확대`, `메모 남기기`). 좌표와 탭 순서는 쓰지 않는다.

Playwright 스모크 `qa/tests/finder-map-smoke.spec.ts`는 같은 경로를 Pixel 7 모바일(Chromium)로 돌린다. `qa/`의 Playwright는 `QA_BASE_URL=http://localhost:3217`로 로컬에 붙일 수 있다(운영 도메인은 설정이 막는다). 회원 픽스처 없이 `page.goto('/explore')`로 시작하고, 미리보기 매물을 보려고 목에 새 회원 쿠키(`jachwi-mock-new-member=true`)를 준다. 목은 회원별로 데이터를 나누지 않아 쿠키가 없으면 늘 매물 2개가 있는 회원이고 미리보기 매물이 보이지 않는다.

## iPhone(WebKit)과 데스크탑 경로 검증

사용자 접속 대부분이 휴대폰이라, 휴대폰 사용자 경로를 WebKit 엔진과 iPhone 기기 설정으로 돈다. 같은 실행기로 데스크탑 경로(Chromium 1440x900)도 돈다. LLM과 에이전트는 쓰지 않는다.

```sh
cd qa && npm ci && npx playwright install webkit chromium   # 처음 한 번(리눅스에서 시스템 라이브러리가 없으면 --with-deps)
npm run test:iphone                                 # 운영 빌드 한 번, serve.mjs --api mock --delay 300, iPhone 경로 전부
npm run test:desktop                                # 같은 조건으로 데스크탑 경로 전부(qa/tests/desktop)
npm run test:iphone -- --device all                 # 둘 다. 목 서버는 기기마다 새로 띄운다
npm run test:iphone -- --dist <dist> --port <빌드 때 포트>   # 이미 만든 운영 빌드(build-variant.sh)를 쓴다
npm run test:iphone -- --skip-build                 # frontend/dist 를 다시 쓴다(빌드 때 포트가 4320이어야 한다)
npm run test:iphone -- checklist                    # 경로 하나만(파일 이름 일부)
```

- 데스크탑과 휴대폰은 다른 컴포넌트라 경로 파일을 `qa/tests/desktop`, `qa/tests/iphone`에 따로 둔다. 데스크탑이 휴대폰과 다른 길로 가는 화면(주소 검색, 위치 선택, 사진 관리)은 데스크탑 경로가 그 길을 따른다.
- 경로가 일부러 일으키는 문제(토큰 갱신을 보려고 낸 401, 앱이 일부러 취소하는 앞 요청)는 그 경로의 `test.use({ expectedProblems: /.../ })`로만 판정에서 뺀다. 식 하나이고 `<종류> <내용> <주소>` 줄에 맞춘다. 뺀 것도 `problems.json`의 `intended`에 남는다.
- Chromium은 본문을 읽지 않은 204 응답을 받은 뒤에도 `net::ERR_ABORTED`로 한 번 더 알린다(fetch 하나로 재현된다). 픽스처는 204를 받은 요청의 이 경우만 세지 않는다.
- 이 노트북은 여유 메모리가 1.4GB쯤이라 운영 빌드가 커널에 죽을 수 있다(webpack 1.4GB). 그때는 `frontend`에서 `npx webpack --config webpack/webpack.config.cjs --mode production --no-devtool --no-optimization-minimize --no-performance-hints`(`API_BASE_URL=http://localhost:4320`)로 빌드하고 `--skip-build`로 돈다. 동작 검증에는 같고, 크기나 속도 숫자에는 쓰지 않는다.

- 실행 코드는 `qa/scripts/iphone.mjs`, 경로는 `qa/tests/iphone/*.spec.ts`, 공용 픽스처는 `qa/src/iphone.ts`다. Playwright 프로젝트 `iphone`(WebKit, `devices['iPhone 15']`)이다. 이 프로젝트는 `QA_IPHONE=1`일 때만 생겨 그냥 `npm test`는 dev에 이 경로를 돌리지 않고, 픽스처는 `localhost`가 아닌 주소를 거절한다.
- 지도 키(`NAVER_MAP_CLIENT_ID`, 환경 변수나 `frontend/.env.local`)가 있으면 실제 SDK, 없으면 `map-sdk-stub.mjs`로 돌리고 지도 위 요소를 보는 경로(홈 지도, 동네 찾기)는 이유를 남기고 건너뛴다. `--map real|stub`으로 정할 수 있다.
- 경로마다 끝 상태를 사용자 눈으로(ARIA 이름, 보이는 글자) 확인하고 스크린샷을 남긴다. 끝나면 우리 출처의 콘솔 오류와 실패한 요청이 0인지 본다. 네이버 지도 SDK와 타일 같은 바깥 출처 오류는 판정에 넣지 않고 `problems.json` 첨부와 `바깥 출처 오류` 주석으로 남긴다.
- 결과: `qa/runs/<iphone|desktop>/summary.md`(경로별 결과, 걸린 시간), `shots/`, `html/`(Playwright 리포트), `timing.json`.
- 경로가 실패하면 경로를 약하게 고치지 않는다. 앱 버그일 수 있으니 실패와 원인을 적는다.
- `.github/workflows/qa-iphone.yml`이 주 1회와 수동 실행(workflow_dispatch)으로 main을 돈다. PR마다 돌지 않는다. 결과는 아티팩트 `qa-iphone`과 실행 요약이다.
- 이 노트북에서 WebKit이 `libavif.so.16`을 못 찾으면(sudo 없음) `apt-get download libavif16 libgav1-1 libyuv0`로 받은 `.so`를 `~/.cache/ms-playwright/webkit-*/minibrowser-wpe/sys/lib/`에 풀어 둔다. CI는 `--with-deps`로 깐다.
- 실제 iOS Safari와 다른 점은 각 기능 파일의 Gotchas에 있다. 요점: WebKit 엔진이지만 iOS 실기기가 아니고(주소창, 안전 영역, 키보드 높이 없음), 끌기는 마우스 포인터로 흉내 내며 핀치와 지도 끌기는 하지 않는다.

## Evidence

저장 위치: `qa/runs/verify-jachwi/<기능>-<날짜>/` (`qa/runs/`는 git 제외이고 cleanup이 지우지 않는다).

```
evidence/NN-<단계>.png          take_screenshot filePath
evidence/NN-<단계>.aria.txt     take_snapshot filePath
evidence/<요청>.network-response get_network_request responseFilePath
evidence/network.txt            list_network_requests 결과(fetch, xhr, document)를 옮겨 적은 것
perf/<화면>-load.trace.json.gz  performance_start_trace filePath
result.md                       경로, 판정, 부수효과, 조건이 붙은 숫자
```

증명 기준:

- 실제 사용자 경로로 한다. 내부 setter나 테스트 전용 엔드포인트를 쓰지 않는다. 행동 직전 상태, 행동, 결과 상태를 모두 남긴다.
- 화면에 보이는 것과 함께 부수효과를 본다. 동네 찾기는 `GET /api/commute-areas/with-rents` 200과 쿼리 값, 매물 저장은 저장 뒤 새로고침해서 다시 보이는지.
- 로딩 성능은 DevTools 트레이스와 네트워크 기록으로 남긴다. 조건을 숫자와 함께 적는다: 화면, 캐시 무시 여부, 스로틀(`CPU throttling`, `Network throttling`), 빌드(webpack dev는 비압축이라 운영보다 느리다), 지도 모드(DEMO). 순서: `navigate_page`로 대상 주소를 연다, `performance_start_trace`(`reload: true`, `ignoreCache: true`, `filePath`), 요약의 LCP, TTFB, 렌더 지연, CLS를 `result.md`에 표로 적는다. 더 파려면 `performance_analyze_insight`. 전후 비교는 같은 조건으로 두 번 돌려 한 표에 둔다.
- 네트워크 헤더에는 Bearer 토큰이 들어 있다. `get_network_request`의 헤더 출력을 증거 파일이나 PR 본문에 옮기지 않는다(본문 파일만 저장).
- 화면 변경 PR이면 전후 GIF를 남긴다. 만드는 도구와 올리는 곳은 각자 환경에 둔다(이 스킬에 넣지 않는다).

## 다른 기기에서 돌리기

- Node 22.x로 `frontend`, `qa`에서 `npm ci`를 한다.
- `frontend/.env.local`에 `MAP_PROVIDER_MODE=naver`와 네이버 키(`NAVER_MAP_CLIENT_ID`, `NAVER_SEARCH_CLIENT_ID`)가 있어야 실제 지도가 나온다. 키의 허용 도메인에 `http://localhost:<포트>`가 있어야 한다. 이 파일은 커밋하지 않는다.
- 스크립트는 `ss`가 없으면 `lsof`, `setsid`가 없으면 `nohup`을 쓴다(macOS).
- 스냅샷 uid와 HTML 구조는 기기가 달라도 같지만 글꼴 때문에 스크린샷 픽셀은 다르다. 기준 스크린샷은 같은 기기에서 찍은 것끼리만 견준다.

## Cleanup

```sh
.claude/skills/verify-jachwi/scripts/cleanup.sh 3217
```

launch가 띄운 프로세스만 종료하고 상태 폴더를 지운다. 이름으로 죽이지 않는다. MCP로 연 탭은 `close_page`로 닫는다. 증거는 지우지 않는다. 실패한 시도 뒤에도 실행한다.

## Helpers

| 스크립트                    | 호출                                                                | 하는 일                                              |
| --------------------------- | ------------------------------------------------------------------- | ---------------------------------------------------- |
| `scripts/launch.sh [포트]`  | `.claude/skills/verify-jachwi/scripts/launch.sh 3217`               | 프론트를 mock(MSW)으로 띄우고 준비될 때까지 기다린다 |
| `scripts/doctor.sh [포트]`  | 위와 같은 경로                                                      | 읽기 전용 점검                                       |
| `scripts/cleanup.sh [포트]` | 위와 같은 경로                                                      | 우리가 띄운 서버만 종료                              |
| `scripts/build-variant.sh`  | `build-variant.sh <이름> <ref> <포트>`                              | 비교할 커밋을 따로 꺼내 운영 빌드                    |
| `scripts/serve.mjs`         | `node serve.mjs --dist <dist> --port <포트> --api mock --delay 300` | 빌드를 내보내고 `/api`를 목(고정 지연)으로 답함      |
| `scripts/baseline.mjs`      | `node baseline.mjs --base <주소> --out <폴더>`                      | 주요 화면 기준 스크린샷(데스크탑, 휴대폰)            |
| `scripts/compare.mjs`       | `node compare.mjs <전> <후> <출력>`                                 | 다른 픽셀 비율과 나란히 보기 그림                    |
| `scripts/measure.mjs`       | `node measure.mjs --before <주소> --after <주소> ...`               | 사용자 순간을 전후로 재고 verdict.md 초안            |
| `scripts/verdict.mjs`       | `node verdict.mjs <runs.jsonl>`                                     | 판정 다시 계산                                       |
| `scripts/screens.mjs`       | (import)                                                            | 주요 화면, 라우트, 사용자 기준 순간, 우선순위        |
| `scripts/map-sdk-stub.mjs`  | `node map-sdk-stub.mjs --port 4443`                                 | 키 없이 지도 SDK 자리를 같은 무게의 목으로 답함      |
| `scripts/ci-verdict.mjs`    | `node ci-verdict.mjs --scope <json> --before <주소> --after <주소>` | CI 판정 묶음: 화면 고르기, 측정, 비교, PR 댓글       |

## 유지

앱이 바뀌면 `/pstack:maintain-verification-skill`로 `features/`를 맞춘다. 각 기능 파일의 상태 줄(`검증됨` 또는 `초안`)을 고치는 것이 그 일의 일부다.
