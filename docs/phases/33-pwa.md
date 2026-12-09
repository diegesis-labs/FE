# Phase 33: 앱으로 설치하기 (PWA)

- 상태: 승인됨
- 선행 phase: [32 공식 로고 넣기](32-brand-logo.md) ([#74](https://github.com/diegesis-labs/FE/issues/74)) (manifest가 쓰는 아이콘 파일을 32가 만든다. 32가 머지된 `origin/main`에서 시작)
- 관련 이슈: [#75](https://github.com/diegesis-labs/FE/issues/75)
- 브랜치: `feat/75-pwa`
- 계획 커밋: (승인 후 이 문서만 커밋·푸시한 해시)
- 구현 커밋: (구현 완료 후 커밋 해시)
- 리뷰 문서: [33-pwa-review.md](../reviews/33-pwa-review.md) (리뷰 단계에서 작성)

## 목표

휴대폰과 데스크톱에서 Diegesis를 앱으로 설치할 수 있다. 설치한 앱은 주소창 없이 열리고, 홈 화면에 D 아이콘과 "Diegesis" 이름이 보인다. 인터넷이 끊긴 채 열면 브라우저 오류 화면 대신 우리 오프라인 안내 화면이 나온다.

## 배경

- 2026-12-09 동욱 결정: 로고 작업(Phase 32)과 함께 PWA도 한다. 서비스 워커, nginx, 기기별 로그인 확인이 걸려 있어 32와 나눈다.
- Confluence 최신 회의록(2026-12-08 전체 회의, 2026-12-07 음악팀 5차, 2026-12-03 개발팀, 2026-12-09에 읽음)에는 PWA에 관한 결정이 없다.
- 지금 FE에는 manifest도, 운영용 서비스 워커도 없다. 서비스 워커는 데모 모드(`VITE_API_MOCK=true`, 개발 서버와 PR 미리보기)의 MSW(`/mockServiceWorker.js`)뿐이다. 운영 빌드는 예전 데모 모드가 남긴 MSW 워커를 지운다 (`app/mocks/enable-mocking.ts`, Phase 23).
- 운영 화면 응답에는 CSP가 붙는다 (`deploy/nginx/snippets/csp.conf`). `worker-src 'self'`, `default-src 'self'`라 같은 출처의 서비스 워커와 manifest는 지금 CSP로 열린다. `script-src`는 `index.html`의 테마 스크립트 해시만 허용하므로 **새 인라인 스크립트를 쓰지 않는다.**

## 범위

### 하는 것

1. **manifest** (`public/manifest.webmanifest`)
   - `name`·`short_name`: `Diegesis`, `lang`: `ko`, `id`·`start_url`·`scope`: `/`
   - `display`: `standalone`
   - `icons`: Phase 32의 `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`(`purpose: maskable`)
   - `background_color`, `theme_color`: `pine-950`(`#012E29`). 설치한 앱이 뜰 때 Android가 이 색 바탕에 아이콘을 보여 준다.
   - `description`: 로그인 화면 문구와 같은 "장면에 맞는 음악과 함께 읽는 책"
2. **`index.html`**: `<link rel="manifest">`, `theme-color` 메타 두 개(라이트 `cream-50`, 다크 `pine-950`, `media="(prefers-color-scheme: …)"`)를 넣는다.
3. **테마 색 맞추기**: 앱이 뜰 때와 사용자가 테마를 바꿀 때(`ThemeProvider`) `theme-color` 메타의 값을 지금 화면 바탕색으로 바꾼다. 메타의 `media`는 OS 테마만 보므로, 앱 안에서 OS와 다른 테마를 고른 사용자는 이것이 없으면 상태 표시줄 색이 화면과 어긋난다.
4. **서비스 워커** (`public/sw.js`, 손으로 쓴 작은 파일)
   - 설치할 때 오프라인 화면(`/offline.html`)과 그 화면이 쓰는 워드마크 두 장만 캐시에 넣는다.
   - **화면 이동(navigation) 요청만** 가로챈다. 네트워크로 그대로 보내고, 네트워크가 실패했을 때만 캐시의 오프라인 화면을 준다.
   - `/api/`로 가는 이동(Google 로그인 시작과 돌아오는 주소)은 가로채지 않는다. 그 밖의 요청(JS·CSS·이미지·글꼴·API·음원)도 가로채지 않는다. 그래서 앱 코드와 데이터가 낡은 캐시에서 나올 일이 없다.
   - 캐시 이름에 버전을 붙이고, 새 워커가 켜질 때 예전 캐시를 지운다. `skipWaiting`·`clients.claim`을 쓴다 (오프라인 화면만 다루므로 바로 바꿔도 화면이 깨지지 않는다).
5. **워커 등록** (`app`): 운영 빌드(`import.meta.env.PROD`)이고 데모 모드가 아닐 때만 `/sw.js`를 등록한다. 데모 모드에서는 MSW 워커와 범위(`/`)가 겹쳐 서로를 바꿔 버리므로 등록하지 않는다. 브라우저가 서비스 워커를 못 쓰거나 등록에 실패해도 화면은 그대로 뜬다.
6. **오프라인 화면** (`public/offline.html`): 워드마크, "인터넷에 연결되어 있지 않습니다", "연결되면 다시 시도해 주세요", `다시 시도`(`/`로 가는 링크). 스크립트 없이 HTML과 CSS만 쓴다. 색은 디자인 시스템 값(`cream-50`, `charcoal-800`, `pine-950` 등)을 그대로 적고, 라이트·다크는 `prefers-color-scheme`으로만 나눈다.
7. **nginx**: `location = /sw.js`를 따로 두고 `Cache-Control: no-cache`를 붙인다 (`mockServiceWorker.js`와 같은 방식, 없으면 404). `.webmanifest`가 `application/manifest+json`으로 나가는지 확인하고, 아니면 `types`를 더한다.
8. **문서**: architecture.md(컨테이너, 서비스 워커 두 종류와 등록 조건), 디자인 시스템(오프라인 화면, `theme-color`)을 고친다.

### 하지 않는 것

- **앱 파일과 데이터를 캐시하지 않는다.** 책 본문·음원을 내려받아 오프라인으로 읽는 기능은 하지 않는다. 앱 셸 캐시(Workbox precache)도 하지 않는다. 배포한 새 버전이 캐시 때문에 늦게 반영되는 문제와 로그인·서명된 음원 주소가 캐시와 얽히는 문제를 이 phase에서 만들지 않는다. 다시 열 때 빠르게 뜨는 것은 지금처럼 HTTP 캐시(`/assets/` 1년 immutable)가 맡는다.
- `vite-plugin-pwa`·Workbox를 쓰지 않는다. 오프라인 화면 하나만 다루므로 손으로 쓴 워커가 더 작고 읽기 쉽다. 앱 셸 캐시가 필요해지면 그때 다시 정한다.
- 우리 화면 안의 "앱 설치" 버튼, iOS용 설치 안내는 만들지 않는다. Chrome·Edge는 주소창의 설치 버튼, iOS는 Safari 공유 메뉴의 "홈 화면에 추가"를 쓴다.
- 푸시 알림, 백그라운드 동기화, 스토어 등록은 하지 않는다.
- 스플래시 화면 시안(디자인 회의)은 만들지 않는다. Android는 manifest로 만든 기본 시작 화면을 쓴다.
- PR 미리보기(데모 모드)에서는 설치를 확인하지 않는다. 워커를 등록하지 않으므로 오프라인 화면이 없다.

## 설계

### FSD 배치

| 레이어 | 슬라이스·세그먼트 | 만들거나 바꿀 것                                                                                                                                       |
| ------ | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| app    | `pwa/`            | `register-service-worker.ts`: `registerServiceWorker({ isProd, isMock, serviceWorker })`. 조건이 맞으면 `/sw.js`를 등록                                |
| app    | –                 | `main.tsx`: 렌더 뒤에 `registerServiceWorker(…)`를 부른다 (첫 화면을 늦추지 않게 기다리지 않는다)                                                      |
| shared | `lib/theme`       | `theme-color.ts`: `syncThemeColor(doc, color)`. 모든 `meta[name="theme-color"]`의 값을 `color`로. `ThemeProvider`가 계산된 `body` 바탕색을 넘겨 부른다 |
| –      | `public/`         | `manifest.webmanifest`, `sw.js`, `offline.html`                                                                                                        |
| –      | `deploy/nginx`    | `location = /sw.js`, 필요하면 manifest MIME                                                                                                            |

- 색 값을 코드에 적지 않는다 (lint가 문자열 안의 색 값을 막는다). `ThemeProvider`가 이미 테마를 바꾼 뒤 읽는 `getComputedStyle(document.body).backgroundColor`(`bg-background` 토큰)를 그대로 넘긴다. 토큰이 바뀌어도 따로 고칠 곳이 없다.
- 지금 `ThemeProvider`는 첫 화면에서 `.dark`가 이미 맞으면 일찍 끝난다. 그 앞에서 색을 맞춰야 첫 화면에도 적용된다.
- `index.html`의 `theme-color` 메타 두 개의 값(`#FFFEF1`, `#012E29`)은 HTML이라 lint 대상이 아니다. 토큰과 같은 값인지는 리뷰에서 본다.

### 서비스 워커 판정 (`public/sw.js`)

| 요청                                      | 처리                                                |
| ----------------------------------------- | --------------------------------------------------- |
| 같은 출처, `mode: navigate`, `/api/` 아님 | 네트워크. 실패(오프라인)하면 캐시의 `/offline.html` |
| 같은 출처, `mode: navigate`, `/api/…`     | 가로채지 않음 (Google 로그인 시작·콜백, 로그아웃)   |
| 그 밖의 모든 요청                         | 가로채지 않음 (`respondWith`를 부르지 않는다)       |

- 서버가 500을 주는 것처럼 네트워크는 됐는데 응답이 실패한 경우는 그 응답을 그대로 보여 준다. 오프라인 화면은 연결 자체가 안 될 때만이다.
- 오프라인 화면 응답에는 캐시할 때 받은 헤더(CSP 포함)가 그대로 붙는다. 그래서 오프라인 화면에 인라인 스크립트를 쓰면 막힌다 (위 6번에서 스크립트를 쓰지 않는 이유).

### 로그인과 설치한 앱

- Google 로그인은 `/api/auth/google/login` → Google → `/api/auth/google/callback` → 앱으로 화면을 옮긴다. 설치한 앱(standalone)에서 범위(`/`) 밖인 Google 주소로 가면 Android는 앱 안에 브라우저 막대가 달린 창으로, iOS는 앱 안의 Safari 창으로 연다. 돌아온 뒤 로그인 쿠키가 설치한 앱에 남는지는 **기기에서 확인해야 한다** (아래 "위험과 열린 질문").
- Phase 31의 운영 주소 리디렉션과는 겹치지 않는다. 설치는 운영 주소에서만 하고, `start_url`이 상대 경로(`/`)다.

### 화면과 상태

- 온라인: 지금과 같다. 워커가 화면에 관여하지 않는다.
- 오프라인으로 앱을 열거나 링크를 누름: 오프라인 화면. `다시 시도`를 누르면 `/`로 다시 이동해 본다.
- 앱이 이미 떠 있는 동안 끊기면: 지금처럼 각 화면의 에러 상태(`ErrorState`)가 나온다. 워커는 API를 가로채지 않는다.

### 새 의존성

없음.

## 테스트 계획

| 바꿀 동작                                                                                     | 테스트 파일                                                                              | RED에서 실패할 이유            |
| --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------ |
| 운영 빌드이고 데모 모드가 아니면 `/sw.js`를 범위 `/`로 등록한다                               | `src/app/pwa/register-service-worker.test.ts`                                            | `registerServiceWorker`가 없다 |
| 개발 서버, 데모 모드, 서비스 워커 없는 브라우저에서는 등록하지 않는다                         | (같은 파일)                                                                              | (같음)                         |
| 등록이 실패해도 예외가 밖으로 나가지 않는다                                                   | (같은 파일)                                                                              | (같음)                         |
| `theme-color` 메타가 여럿이면 모두 넘긴 색이 되고, 없으면 에러 없이 끝난다                    | `src/shared/lib/theme/theme-color.test.ts`                                               | `syncThemeColor`가 없다        |
| 워커: 오프라인일 때 화면 이동은 `/offline.html`을, `/api/` 이동과 다른 요청은 가로채지 않는다 | `scripts/service-worker.test.mjs` (`node:test`, `vm`으로 `sw.js`를 가짜 `self`에서 실행) | `public/sw.js`가 없다          |
| 워커: 설치 때 오프라인 화면과 워드마크를 캐시하고, 켜질 때 예전 버전 캐시를 지운다            | (같은 파일)                                                                              | (같음)                         |

- `public/sw.js`는 `src/`가 아니라 TDD 대상 목록에는 없지만, 같은 방식(RED 먼저)으로 한다. 스크립트 테스트(`node --test`)도 RED 커밋에 넣을 수 있고 CI 검사 8이 돌린다.
- manifest, `offline.html`, nginx 설정, 실제 설치는 테스트가 아니라 리뷰에서 기기로 확인한다.

## 작업 단계

- [ ] 1. 세 테스트 파일을 쓰고 실패를 확인해 RED 커밋한다.
- [ ] 2. `register-service-worker.ts`, `theme-color.ts`를 구현하고 `main.tsx`, `ThemeProvider`에 잇는다.
- [ ] 3. `public/sw.js`, `offline.html`, `manifest.webmanifest`를 쓰고 `index.html`에 링크와 메타를 넣는다.
- [ ] 4. nginx에 `/sw.js` 위치와 manifest MIME을 넣고, 로컬 컨테이너(`docker build` → `docker run`)로 헤더를 확인한다.
- [ ] 5. architecture.md, 디자인 시스템을 고친다.
- [ ] 6. `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:scripts`, `pnpm build`를 통과시킨다.
- [ ] 7. 운영에 배포한 뒤 아래 기기 확인을 한다.

## 완료 기준

- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm test`, `pnpm test:scripts`가 통과한다.
- [ ] 로컬 컨테이너에서 `/sw.js`가 `Cache-Control: no-cache`로, `/manifest.webmanifest`가 `application/manifest+json`으로 나온다.
- [ ] 운영 주소에서 Chrome DevTools Application 패널: manifest에 오류가 없고, 서비스 워커 `/sw.js`가 활성이다. 데모 모드(PR 미리보기)에는 `/sw.js`가 등록되지 않고 MSW만 있다.
- [ ] 데스크톱 Chrome에서 주소창 설치 버튼으로 설치되고, 주소창 없는 창으로 열린다.
- [ ] Android Chrome에서 "앱 설치"로 설치되고, 홈 화면에 D 아이콘(마스크 모양에 맞게 잘림)과 "Diegesis"가 보인다.
- [ ] iOS Safari "홈 화면에 추가"로 설치되고, 주소창 없이 열린다.
- [ ] **설치한 앱에서 Google 로그인이 끝까지 되고, 앱을 닫았다 열어도 로그인이 유지된다** (Android, iOS 각각).
- [ ] 설치한 앱에서 음원이 재생된다 (서명된 음원 주소를 워커가 건드리지 않는다).
- [ ] 비행기 모드로 설치한 앱을 열면 오프라인 화면이 나오고, 연결한 뒤 `다시 시도`로 앱이 뜬다.
- [ ] 앱에서 테마를 바꾸면 설치한 앱의 상태 표시줄 색이 따라 바뀐다 (Android).
- [ ] 새 버전을 배포하면 설치한 앱을 다시 열었을 때 새 버전이 뜬다 (앱 파일을 캐시하지 않으므로).
- 기기가 없어 확인하지 못한 항목은 리뷰 문서에 "확인 못 함"으로 적는다.

## 위험과 열린 질문

- **iOS 설치 앱의 Google 로그인.** iOS는 설치한 앱에서 범위 밖 주소를 앱 안의 Safari 창으로 열고, 그 창과 앱의 쿠키가 나뉠 수 있다. 로그인 뒤 콜백이 그 창 안에서 끝나면 앱으로 돌아오지 않거나 쿠키가 앱에 없을 수 있다. 기기에서 먼저 확인하고, 깨지면 코드보다 이 문서를 먼저 고친다 (선택지: iOS 설치 앱에서는 Safari로 로그인하도록 안내하기, iOS에는 설치를 권하지 않기).
- **데모 모드와 운영의 워커가 같은 브라우저에서 만날 일**은 출처가 달라(PR 미리보기 주소 ≠ 운영 주소) 없다. 운영 주소에서 데모 빌드가 돈 적이 있으면 Phase 23의 정리 코드가 MSW 워커를 지운다.
- **manifest 아이콘 색.** 다크 워드마크의 색 문제(Phase 32 열린 질문)는 아이콘과 관계없다. 아이콘은 `pine-950` 바탕이라 라이트·다크 홈 화면 모두에서 보인다.
- **CSP 변경이 필요할지.** `manifest-src`를 따로 적지 않으면 `default-src 'self'`가 적용되어 같은 출처 manifest는 열린다. 구현 중 막히는 것이 있으면 문서를 고친 뒤 CSP를 바꾼다.

## 변경 기록

- 2026-12-09: 작성
- 2026-12-09: 승인 (동욱). 문서는 먼저 커밋하고, 코드는 32가 머지된 `origin/main`을 합친 뒤 시작
