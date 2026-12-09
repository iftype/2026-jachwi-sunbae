# 프론트엔드 배포

main push에서 GitHub Actions가 Node 22로 검사·빌드하고 `frontend.tar.gz`를 S3의 `deploy/{sha}/`에 올린다. SSM 배포 스크립트가 단일 EC2의 Nginx root `/var/www/jachwi-sunbae/current`에 연결한다. AWS 구성, GitHub Variables, OIDC 권한, DNS·Certbot 순서는 [운영 배포 문서](../../backend/docs/operations/deployment.md)를 따른다.

## 빌드와 공개 설정

```bash
npm ci
npm run lint
npm run format:check
npm run typecheck
npm test
npm run build
bash deploy/package.sh <40자리-commit-sha>
```

Node는 `.nvmrc`의 22 버전을 사용한다. `build`는 타입 검사와 webpack production bundle을 실행한다. CI에서는 타입 검사를 먼저 실행하므로 bundle 단계는 `build:bundle`을 사용한다.

| 빌드 환경변수           | 운영 값                              |
| ----------------------- | ------------------------------------ |
| `API_BASE_URL`          | `https://api.jachwi-sunbae.kr`       |
| `MAP_PROVIDER_MODE`     | `naver`                              |
| `NAVER_MAP_CLIENT_ID`   | GitHub Variable의 기존 운영 공개 ID  |
| `POSTHOG_PROJECT_TOKEN` | GitHub Variable의 공개 프로젝트 토큰 |
| `POSTHOG_HOST`          | `https://us.i.posthog.com`           |
| `ENABLE_MSW`            | `false`                              |

기존 `webpack/build-environment.cjs`가 값을 읽고 `DefinePlugin`이 `JSON.stringify`로 번들에 넣는다. `publicConfig`는 타입·URL·지도 설정을 검증한다. production 빌드는 기존대로 naver 모드를 강제한다. API URL이나 필수 ID가 누락된 운영 배포는 CI에서 실패한다. Naver Maps Application의 Web 서비스 URL에 `https://www.jachwi-sunbae.kr`을 등록한다.

위 값은 브라우저에 공개된다. DB·JWT·OAuth·Firebase 비밀값과 개인 PostHog API 키는 넣지 않는다. 사용자 행동 분석의 `environment=production` 판정과 마스킹 설정은 유지한다. 분석 이벤트와 대시보드 설명은 [분석 문서](analytics.md)를 따른다.

## 패키징과 정적 파일

[package.sh](../deploy/package.sh)는 운영 index에 noindex가 없는지 확인하고, source map을 제외한 dist 전체와 `{version, commit}` 형태의 `version.json`을 압축한다. webpack 빌드와 publicConfig 코드는 변경하지 않는다. 기존 수동 PostHog sourcemap 업로드 도구는 유지하지만 자동 배포에는 개인 API 키를 추가하지 않는다. 필요한 운영자는 안전한 별도 환경에서 패키징 전에 기존 `upload-posthog-sourcemaps.sh`를 실행한다.

Nginx는 React Router 경로에 SPA fallback을 적용한다. index, version, robots, sitemap, 경계 manifest는 재검증 캐시로 제공하고 contenthash 자산은 1년 immutable로 제공한다. source map은 Nginx에서도 차단한다.

행정동·법정동 경계의 manifest, 전국/시도별 원본과 gzip, 기존 시도별 Brotli 파일을 모두 보존한다. Nginx는 `gzip_static`으로 `.geojson` 요청에 해당 `.gz`를 제공하고 MIME은 `application/geo+json`으로 설정한다. Brotli 모듈은 필수가 아니며 `.br` 협상 기능은 사용하지 않는다. CloudFront Function, S3 정적 웹 호스팅과 invalidation은 필요하지 않다.

열린 탭이 이전 chunk나 manifest를 참조할 수 있어 배포 시 이전 contenthash 파일을 보존한다. 현재·이전 정상 릴리스는 자동 삭제하지 않으며 디스크 정리는 운영자가 별도로 수행한다.

## 배포 확인

아래 요청은 운영 배포 후 확인 절차다. 운영자는 신규 환경의 실제 기능 검증을 완료했으며, 이후 배포도 같은 절차로 점검한다.

```bash
curl -I https://www.jachwi-sunbae.kr/
curl -I https://www.jachwi-sunbae.kr/properties
curl -fsS https://www.jachwi-sunbae.kr/version.json
bash frontend/deploy/verify-deployment.sh frontend/dist/index.html https://www.jachwi-sunbae.kr/index.html
```

SPA 경로는 200이어야 하고 version의 commit이 배포 SHA와 같아야 한다. 기존 검증 도구는 번들 참조와 캐시 헤더를 확인한다. `VERIFY_BOUNDARY_BROTLI`는 켜지 않는다. 자동 배포는 localhost Nginx의 version commit을 확인하며, 실제 로그인·지도·사진 업로드·알림은 HTTPS 전환 후 별도로 확인한다.

## JSX 런타임은 빌드 모드에 따라 갈린다

`webpack.config.js`에서 `@babel/preset-react`에 `development`를 **명시한다.**

```js
['@babel/preset-react', { runtime: 'automatic', development: !isProduction }],
```

명시하지 않으면 babel이 개발 모드로 판단해 `jsxDEV`를 내보낸다. webpack의 `--mode production`은 번들 안의 `NODE_ENV`만 바꾸고 빌드 프로세스의 `NODE_ENV`는 건드리지 않기 때문이다.

React 19의 운영 JSX 런타임에는 `jsxDEV`가 없다. 그래서 **빌드는 성공하고 브라우저에서만 터진다.**

```
Uncaught TypeError: (0 , u.jsxDEV) is not a function
```

빌드·타입·린트·테스트가 모두 통과하므로 CI로는 걸러지지 않는다. 운영 번들을 실제 브라우저에서 열어봐야 드러난다.

Storybook도 GitHub Pages에 정적 배포하므로 같은 규칙을 적용한다. `.storybook/main.ts`의 Babel React preset은 `development: false`로 고정해 `jsxDEV`를 생성하지 않는다. 이를 개발 모드로 바꾸면 Storybook 빌드는 성공해도 Pages에서 컴포넌트를 열 때 같은 오류가 재발할 수 있다.
