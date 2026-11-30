# Phase 23: CSP와 목 API 운영 분리

- 상태: 완료
- 선행 phase: 없음 (21은 문구·타이포그래피·모션 정리가 쓰기로 한 번호라서 23을 쓴다)
- 관련 이슈: [#51](https://github.com/diegesis-labs/FE/issues/51)
- 브랜치: `setup/51-security-hardening` (`origin/main` `abf5010`에서 시작)
- 계획 커밋: `f7dc22f`
- 구현 커밋: `0ce4a31`
- 리뷰 문서: [23-fe-security-hardening-review.md](../reviews/23-fe-security-hardening-review.md)

## 목표

운영 화면에 CSP를 걸어 XSS의 피해를 줄이고, 목 API가 실수로 운영에 배포되지 않게 한다. 예전 데모가 브라우저에 남긴 서비스 워커와 `localStorage` 값도 지운다.

## 배경

- 2026-11-30 점검: 로그인은 BE가 심는 HttpOnly 쿠키로 하고, `localStorage`의 `diegesis-mock-*`는 목 API만 쓴다. 운영 번들에는 목 코드가 없다. 로그인 저장 방식은 바꿀 것이 없고, 아래 세 가지가 남았다.
  1. 운영 응답에 CSP가 없다. [phase 10](10-vercel-deploy.md) 위험 3과 [phase 15](15-gcp-deploy.md)에서 미뤘다.
  2. 트리거의 `_VITE_API_MOCK`은 `fe-main`이 `false`, `fe-pr`이 `true`다. 그런데 `cloudbuild.yaml`의 기본값은 `'true'`다. 트리거의 값이 빠지거나 architecture.md 5장의 "손으로 배포" 명령을 그대로 쓰면 운영이 목으로 배포된다. 문서도 운영이 아직 데모 모드라고 설명한다.
  3. 운영에서 `/mockServiceWorker.js`가 200이고, 예전 데모를 연 브라우저의 서비스 워커를 해제하는 코드가 없다 ([phase 10](10-vercel-deploy.md) 위험 4).
- 읽은 회의 문서 (2026-11-30):
  - 2026-11-28 동욱·래우 회의: 책에 직접 언급된 곡은 Spotify로 재생하고, 나머지는 우리 음악 DB에서 고른다.
  - 2026-12-01 전체 회의: 아직 안건만 있다. Spotify 재생 여부가 안건이다. 이번 범위는 어느 쪽이든 같다.
  - 2026-11-26 디자인 회의: 음악 자동 재생을 기본으로 한다. 이번 범위에는 영향이 없다.
- BE 계약: 음원은 Cloudflare R2의 서명된 주소(`audio_url`)로 브라우저가 직접 받는다. 음악 phase에서 CSP를 넓혀야 한다 (위험 1).

## 범위

### 하는 것

1. nginx의 화면 응답에 CSP 추가
2. `index.html`의 인라인 스크립트와 CSP의 해시가 같은지 CI에서 검사
3. `cloudbuild.yaml`의 `_VITE_API_MOCK` 기본값을 `'false'`로 변경
4. 목을 끈 이미지에서 `mockServiceWorker.js`를 빼고, 없으면 404로 응답
5. 목을 끈 배포 빌드에서 예전 목 서비스 워커와 `diegesis-mock*` 값 정리
6. 실제 설정과 다른 문서 수정: architecture.md 3장·5장, README, `.env.example`

### 하지 않는 것

- BE 레포의 모든 파일. `require_admin` 적용과 `/api/docs` 공개 여부는 BE에서 정한다.
- 로그인과 쿠키 방식, `diegesis-theme` 저장 방식
- GCP 트리거와 Cloud Run 설정. `fe-pr`은 트리거에 `true`가 있어서 미리보기는 계속 데모 모드다.
- `/api/` 응답의 헤더. nginx는 BE의 응답을 지금처럼 그대로 넘긴다.
- R2와 Spotify 주소를 미리 허용하는 것. 주소와 연동 방식이 정해지면 그 phase에서 넣는다.
- 글꼴을 직접 호스팅하는 것, CSP 위반 보고를 모으는 서버
- HSTS 헤더. `.app` 도메인은 브라우저의 HSTS preload 목록에 있어 이미 HTTPS로만 열린다. 다른 도메인을 붙이면 다시 정한다.

## 설계

### FSD 배치

| 레이어 | 슬라이스 | 세그먼트 | 만들거나 바꿀 것                                                                  |
| ------ | -------- | -------- | --------------------------------------------------------------------------------- |
| app    | -        | `mocks/` | `enable-mocking.ts`: 목을 끈 배포 빌드에서 예전 워커와 `diegesis-mock*` 값을 정리 |

`src/` 밖에서 바꾸는 것: `deploy/nginx/`, `Dockerfile`, `cloudbuild.yaml`, `scripts/`, `.env.example`, `README.md`, `docs/architecture.md`.

### CSP

읽기 쉽게 줄을 나눴다. 실제 헤더는 한 줄이다.

```
default-src 'self';
script-src 'self' 'sha256-o4dIwfwSauAl7aDtIG83FT3iXFXic/6S33QNVNZFJH8=';
style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://fonts.googleapis.com;
font-src 'self' https://cdn.jsdelivr.net https://fonts.gstatic.com;
img-src 'self' data:;
connect-src 'self';
worker-src 'self';
object-src 'none';
base-uri 'none';
form-action 'self';
frame-ancestors 'none'
```

- **스크립트**: 우리 파일과 테마 인라인 스크립트 하나만 허용한다. `'unsafe-inline'`과 `'unsafe-eval'`은 넣지 않는다. jsDelivr에는 누구나 파일을 올릴 수 있으므로 `script-src`에 넣지 않고, 글꼴에 필요한 `style-src`와 `font-src`에만 넣는다.
- **스타일**: 운영 번들에 `<style>`을 만드는 코드가 있다. 시트(Radix Dialog)의 스크롤 잠금이 쓰는 것으로 보이며 구현할 때 확인한다. 이 때문에 `style-src`에만 `'unsafe-inline'`을 허용한다.
- **해시**: 2026-11-30에 소스와 운영 `index.html`의 인라인 스크립트 해시가 같은 것을 확인했다. 스크립트는 공백 하나만 바뀌어도 막히므로, `scripts/csp-hash.test.mjs`가 `index.html`로 계산한 해시와 nginx 설정의 해시를 비교한다. CI의 `pnpm test:scripts`가 이미 `scripts/*.test.mjs`를 돌리므로 워크플로는 바꾸지 않는다.
- **적용 방식**: Report-Only를 거치지 않고 바로 적용한다. 위반 보고를 받을 서버가 없어서 Report-Only로는 사용자의 위반을 알 수 없다. 머지 전에 목을 켠 이미지와 끈 이미지에서 화면을 모두 열어 위반이 없는지 확인한다.
- **위치**: `location /`과 `/assets/`는 `security-headers.conf`를 include 한다. CSP는 새 파일 `csp.conf`에 두고 `location /`에서만 include 한다. `/mockServiceWorker.js`에는 CSP를 붙이지 않는다. MSW는 목이 없는 요청(글꼴 등)을 워커 안에서 `fetch`로 다시 보낸다. 이 요청에는 워커 파일의 CSP가 적용되므로, 화면의 CSP를 붙이면 `connect-src 'self'`가 데모의 외부 글꼴을 막을 수 있다.

### 목 API 분리

- **`Dockerfile`**: 빌드한 뒤 `VITE_API_MOCK`이 `true`가 아니면 `dist/mockServiceWorker.js`를 지운다. 로컬 개발에 필요한 `public/mockServiceWorker.js`는 그대로 둔다.
- **nginx**: `location = /mockServiceWorker.js`를 더한다. 기본 보안 헤더와 `no-cache`를 붙이고, 파일이 없으면 `index.html`이 아니라 404를 준다.
- **정리 코드**: `enableMocking()`은 목이 꺼져 있고 `import.meta.env.PROD`이면 아래를 실행한다. 개발 서버에서는 실행하지 않아서 목 시나리오 값이 남는다.
  - 스크립트 경로가 `/mockServiceWorker.js`인 서비스 워커만 해제한다. 나중에 다른 서비스 워커를 쓰더라도 건드리지 않는다. 파일만 지우면 브라우저에 설치된 워커는 남으므로 해제 코드도 필요하다.
  - `localStorage`의 `diegesis-mock`, `diegesis-mock-session`, `diegesis-mock-role`을 지운다. `diegesis-theme`은 남긴다.
  - 첫 화면이 늦어지지 않게 끝나기를 기다리지 않는다. 서비스 워커나 저장소를 못 쓰는 브라우저에서도 화면은 떠야 하므로 실패는 무시한다.

### API

바뀌지 않는다.

### 화면과 상태

눈에 보이는 변화는 없다. CSP를 적용한 뒤에도 테마, 글꼴, 시트, 리더가 지금과 같아야 한다.

### 새 의존성

없음. 해시 검사는 Node 기본 모듈(`node:crypto`, `node:test`)만 쓴다.

## 작업 단계

- [x] 1. `cloudbuild.yaml`의 기본값을 `'false'`로 바꾼다.
- [x] 2. `Dockerfile`과 nginx에서 `mockServiceWorker.js`를 빼고 404를 설정한다.
- [x] 3. `enable-mocking.ts`에 정리 코드를 넣는다.
- [x] 4. `csp.conf`와 해시 검사 테스트를 만든다.
- [x] 5. 목을 켠 이미지와 끈 이미지를 로컬에서 띄워 헤더와 화면을 확인한다.
- [x] 6. architecture.md, README, `.env.example`을 실제 설정에 맞춘다. 음악 phase에서 CSP를 넓혀야 한다는 것도 적는다.

## 완료 기준

- [x] `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm test:scripts`가 통과한다.
- [x] `/`, `/login`, `/books/<id>`의 응답에 위 CSP와 기존 보안 헤더 4개가 있다. `/mockServiceWorker.js`와 `/api/`에는 nginx가 CSP를 붙이지 않는다.
- [x] 목을 켠 이미지에서 책 목록, 리더, 로그인, 관리자 화면, 시트를 열어도 콘솔에 CSP 위반이 없고 글꼴이 로드된다.
- [x] 목을 끈 이미지에서 로그인 화면을 열어도 콘솔에 CSP 위반이 없고 글꼴이 로드된다. 로그인 버튼을 누르면 `/api/auth/google/login`으로 이동한다.
- [x] 저장된 다크 테마가 첫 화면부터 적용된다 (인라인 스크립트가 막히지 않는다).
- [x] 허용하지 않은 인라인 스크립트를 화면에 넣으면 CSP가 실행을 막는다.
- [x] `index.html`의 인라인 스크립트를 한 글자 바꾸면 `pnpm test:scripts`가 실패한다.
- [x] 목을 끈 이미지에서 `/mockServiceWorker.js`는 404고, JS에 MSW 코드와 목 데이터가 없다. 목을 켠 이미지에서는 200이고 목이 동작한다.
- [x] 같은 주소에서 목을 켠 이미지를 연 뒤 끈 이미지를 열면 목 서비스 워커와 `diegesis-mock*` 값은 없어지고 `diegesis-theme`은 남는다.
- [x] `_VITE_API_MOCK`을 주지 않은 Cloud Build는 목을 끄고 빌드한다 (`cloudbuild.yaml`의 기본값으로 확인). PR 미리보기는 계속 데모 모드로 뜬다.
- [x] BE 레포, GCP 설정, `.github/`, `package.json`, `pnpm-lock.yaml`이 바뀌지 않았다.

## 위험과 열린 질문

1. **음악 기능이 CSP에 막힌다.** 음악 phase에서 R2 주소를 `media-src`에 넣어야 하고, `fetch`로 음원을 받으면 `connect-src`에도 넣어야 한다. Spotify를 쓰기로 하면 연동 방식에 따라 `script-src`, `frame-src`, `connect-src` 등을 넓힌다. 필요한 주소는 그때 Spotify 공식 문서에서 확인하고, 음악 phase의 완료 기준에 CSP 확인을 넣는다.
2. **CSP는 XSS를 막는 여러 장치 중 하나다.** React의 기본 이스케이프를 우회하는 코드(`dangerouslySetInnerHTML` 등)를 쓰지 않는 것이 먼저다. 지금 `src/`에는 없다.
3. **`style-src`의 `'unsafe-inline'`은 남는다.** 스타일 주입까지는 막지 못한다. 없애려면 `<style>`을 만드는 라이브러리에 nonce를 넘겨야 하는데, 정적 파일만 주는 nginx는 요청마다 다른 nonce를 만들기 어렵다.
4. **다시 오지 않는 브라우저는 정리하지 못한다.** 정리 코드는 운영 화면을 다시 열어야 실행된다. 열지 않은 브라우저에는 워커가 남지만, 앱이 목을 켜지 않으면 요청을 그대로 통과시키므로 위험은 낮다. Vercel의 옛 배포는 주소가 달라서 이 코드로 정리할 수 없다.
5. **예상하지 못한 CSP 위반이 생기면** 이전 리비전으로 트래픽을 되돌린다 (architecture.md 5장 "되돌리는 법").
6. **실제 Google 로그인은 운영에서 확인해야 한다.** PR 미리보기는 데모 모드라서 실제 로그인을 볼 수 없다. 머지 후 사용자가 로그인과 로그아웃을 한 번씩 해 본다.

## 변경 기록

- 2026-11-30: 작성, 사용자 승인
- 2026-11-30: 리뷰 통과. 계획은 바뀌지 않았다. 운영의 실제 로그인은 머지 후 확인한다 (위험 6)
