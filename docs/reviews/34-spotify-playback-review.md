# Review 34: Spotify 연결과 지정 곡 재생

- 대상 phase: [34-spotify-playback.md](../phases/34-spotify-playback.md)
- 리뷰 대상: 브랜치 `feat/79-spotify-playback`, 기준 커밋 `b64774e` (phase의 마지막 코드 커밋). 비교: `git diff 6893cb3..b64774e` (`6893cb3`은 Phase 33이 머지된 `origin/main`을 합친 커밋)
- 리뷰 계획 커밋: (이 절을 커밋한 뒤 적는다)
- 작성일: 2026-12-11
- 결과: 진행 중

## 1. 리뷰 계획

### 1.1 변경 요약

- `entities/spotify`(새): 재생용 토큰 쿼리 `spotifyTokenQuery`(404 → `null`이 연결 안 됨, 만료 5분 전까지 다시 받지 않음), `getSpotifyToken`·`refreshSpotifyToken`, `connectSpotify`(동의 화면 주소로 이동), `disconnectSpotifyMutation`(끊은 뒤 토큰 캐시를 `null`로).
- `shared/lib/spotify`(새): SDK 스크립트를 한 번만 넣는 `loadSpotifySdk`, 재생 기기 훅 `useSpotifyPlayer`(원하는 대상 `{trackId, playing}`에 맞춤, 끝 판단, `activate`, 언마운트 때 멈춤·`disconnect`), 필요한 만큼만 적은 SDK 타입.
- `shared/api/spotify-play.ts`(새): Spotify Web API 재생 요청(`401`이면 토큰을 새로 받아 한 번 더). **계획 변경**: `shared/lib/spotify/play-track.ts` 대신 `fetch`를 쓸 수 있는 `shared/api`에 뒀다(`60529f7`).
- `shared/lib/router/use-take-search-param.ts`(새): 쿼리 값을 한 번 읽고 `replace`로 지운다. **계획 변경**(`b75806f`).
- `pages/book-reader/lib/scene-music.ts`: `designated` 우선, `finished`(D-73), 같은 곡 이어 재생, `withoutSpotify`, `spotifyTarget`.
- `pages/book-reader/model/use-scene-music.ts`: 토큰 쿼리로 연결 여부를 알고 Spotify 재생기를 붙인다. 도착 응답은 토큰을 기다린 뒤 적용하고, 적용하는 순간에 쓸 수 없게 됐는지 다시 본다(`b64774e`, 10단계 화면 확인에서 찾음). `use-reader.ts`: 넘김·목차 처리기에서 `activate`.
- `features/spotify-connect`(새): 헤더 `SpotifyMenu`, 홈 `SpotifyResultNotice`(연결됐으면 재생 기기를 만들어 Premium 여부를 확인), `lib/result.ts`.
- `ReaderBottomBar.tsx`: 지정 곡이면 "제목 · 아티스트 · Spotify · Spotify에서 열기", `finished`는 곡이 없는 것처럼 비움.
- `app/mocks/spotify.ts`(새)와 `handlers.ts`: 연결 상태, 가짜 SDK, 재생 요청, 시나리오 셋. **계획과 다른 점**: 목의 연결은 콜백 주소를 따로 두지 않고 `connect` 요청에서 바로 연결을 켜고 `/?spotify=connected`를 `authorization_url`로 준다.
- `deploy/nginx/snippets/csp.conf`, `scripts/csp-hash.test.mjs`(허용 스크립트 주소 목록에 `sdk.scdn.co`), `docs/architecture.md`.
- 새 의존성 없음.

### 1.2 완료 기준 확인 방법

| #   | 완료 기준                                                                                                                                              | 확인 방법                                                                                                    | 결과 |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ | ---- |
| 1   | `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm test`가 통과한다                                                                                    | 명령 실행 (`format:check`, `test:scripts`, `check:process`도)                                                |      |
| 2   | (목) 헤더 창에서 연결하면 홈에 "연결했습니다"가 뜨고, 새로고침하면 사라진다. 끊으면 창이 "연결 안 됨"이 된다                                           | Brave에서 창 열기 → 연결 → 안내 문구·주소 확인 → 새로고침 → 끊기                                             |      |
| 3   | (목) `not_registered`·`failed`·`spotify-free`에서 각 안내가 뜬다. `denied`는 아무것도 뜨지 않는다                                                      | 주소 `/?spotify=…`로 열고 `role`·문구 확인                                                                   |      |
| 4   | (목) 연결한 채 장면 2에 가면 첫 `designated`가 Spotify로 재생되고 우리 음원은 나오지 않는다. 곡 줄에 `Spotify`와 `Spotify에서 열기`가 보인다           | 「운수 좋은 날」 1장 3쪽, 곡 줄·링크 속성, 재생 요청 로그, 오디오 요소                                       |      |
| 5   | (목) 지정 곡이 끝나면 곡 줄이 비고, 같은 장면에서 넘기면 끝난 곡의 ID를 보내 `keep`을 받는다. 다른 장면으로 가면 그 장면의 곡이 나온다                 | 30초 기다림 → 곡 줄·버튼, 위치 알림 본문(`fetch` 감시), 다음 장면 곡 줄                                      |      |
| 6   | (목) 연결하지 않았거나 `spotify-free`·`spotify-unavailable`이면 장면 2에서 `embedding`이 재생된다. 연결하지 않은 사용자에게는 SDK 스크립트 요청이 없다 | 시나리오마다 장면 2 곡 줄. 연결하지 않고 `script[src*="sdk.scdn.co"]`와 `window.Spotify`(목은 가짜 SDK) 확인 |      |
| 7   | (목) `spotify-autoplay`에서 `음악 켜기`가 보이고 누르면 재생된다                                                                                       | 새로고침 → 버튼 이름 → 누름 → 이름·포커스                                                                    |      |
| 8   | 리더를 떠나면 Spotify 곡이 멈춘다. 토큰이 `localStorage`·`sessionStorage`에 없다                                                                       | `use-spotify-player.test.ts` 언마운트 테스트, 저장소 검색(목 화면과 코드 `grep`)                             |      |
| 9   | 배포 CSP에 `sdk.scdn.co`(script, frame)와 `api.spotify.com`(connect)이 있다                                                                            | `csp.conf` 읽기, `test:scripts`                                                                              |      |
| 10  | (실제) 등록된 Premium 계정으로 연결하고 지정 곡이 있는 장면에서 그 곡이 Spotify로 처음부터 재생되고 끝나면 멈춘다 (사용자 확인)                        | 사용자에게 확인 요청                                                                                         |      |
| 11  | 색은 의미 토큰만, 문구는 한국어다                                                                                                                      | `pnpm lint`(색 가드레일), 새 화면 문구 읽기                                                                  |      |

### 1.3 공통 확인 항목

| 영역   | 확인할 것                                                                                                   | 확인 방법                                                                                        | 결과 |
| ------ | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ---- |
| FSD    | 아래 레이어가 위 레이어를 import 하지 않는다                                                                | `pnpm lint:fsd`, import 검색                                                                     |      |
| FSD    | 같은 레이어 슬라이스끼리 import 하지 않는다                                                                 | import 검색 (`features/spotify-connect` ↔ 다른 features)                                         |      |
| FSD    | 슬라이스 밖에서는 `index.ts`로만 import 한다                                                                | import 검색                                                                                      |      |
| 디자인 | 색은 의미 토큰만 쓴다 (`#hex`, 팔레트 직접 사용 없음)                                                       | `grep`, `pnpm lint`                                                                              |      |
| 디자인 | 라이트/다크 둘 다 깨지지 않는다                                                                             | 헤더 창·홈 안내·곡 줄을 두 테마로 화면 확인                                                      |      |
| 접근성 | 글자 대비 4.5:1 이상, 키보드로 조작 가능, 아이콘 버튼에 `aria-label`                                        | 코드와 화면, 키보드로 창 열기·닫기, 안내 닫기 뒤 포커스                                          |      |
| 상태   | 로딩, 빈 상태, 에러 상태가 있다                                                                             | 헤더 창의 확인 중·`502`·연결 실패·끊기 실패, 안내의 확인 중                                      |      |
| 보안   | 새 의존성이 phase 문서에 적혀 있고 확인되었다                                                               | `package.json` diff                                                                              |      |
| 보안   | 비밀값, 토큰이 코드나 커밋에 없다                                                                           | diff 검색 (목의 가짜 토큰 문자열만 있어야 함)                                                    |      |
| TDD    | RED 커밋의 테스트가 phase의 테스트 계획과 이번 변경의 완료 기준을 확인한다 (아무 실패나 하는 테스트가 아님) | RED 커밋 diff 읽기 (`d5a70bc`, `2774d70`, `981cf95`, `63eb080`, `9a75655`, `593de59`, `a135820`) |      |
| TDD    | RED 커밋의 실패 이유가 바라던 것이다 (설정 오류, 오타가 아님)                                               | `pnpm check:process`(검사 8)                                                                     |      |
| TDD    | 구현 뒤 테스트가 경계 사례(빈 값, 범위 끝)도 다룬다                                                         | 테스트 파일 읽기                                                                                 |      |

### 1.4 이번 변경에서 특히 볼 것

- **곡 끝 판단** (`use-spotify-player.ts`): 멈춤·위치 0·지난 곡 목록에 그 곡. 사용자가 멈춘 상태(위치 > 0)와 다른 곡의 끝을 끝으로 보지 않는지, 같은 곡의 끝을 두 번 알리지 않는지. 실제 SDK 모양은 사용자 확인(위험 1).
- **경쟁 상태**: 토큰·도착 응답·`account_error`의 순서. 우리 음원으로 넘어간 뒤 늦게 온 Spotify 이벤트를 버리는지. 곡이 바뀐 뒤 늦게 온 재생 요청 실패가 새 곡을 건너뛰게 하지 않는지.
- **두 재생기가 함께 울리지 않음**: `segmentTarget`과 `spotifyTarget` 가운데 하나만 있다(4번 규칙).
- **`getOAuthToken`**: 토큰이 `null`(연결이 끊김)이면 콜백을 부르지 않는다. SDK가 멈춰 있을 때 어떻게 되는지.
- **연결 확인 비용**: 연결하지 않은 사용자도 리더를 열 때마다 `POST /spotify/token`(404)을 한 번 보낸다. `ensureQueryData`가 받아 둔 `null`을 다시 묻지 않는지(위험 5).
- **홈 안내 닫기 뒤 포커스**: 10단계에서 닫기 버튼을 누르면 포커스가 `body`로 갔다. 확인하고 발견 사항으로 다룬다.
- **곡 줄 링크**: `Spotify에서 열기`가 새 탭으로 열린다는 것을 낭독기 사용자가 아는지, 16px 줄 안 링크의 누르는 크기(WCAG 2.5.8 글 속 링크 예외).
- **출처 표시**: Spotify 디자인 가이드가 로고를 요구하는지(위험 4).
- **CSP 테스트 변경**: `script-src`에 외부 주소를 하나 허용했다. 목록이 명시적이고 이유가 적혀 있는지.
- **목**: 콜백 주소 대신 `connect`에서 바로 연결(계획과 다름). 정리 키에 `diegesis-mock-spotify`가 있는지.
- **StrictMode**: 개발에서 재생기를 만들었다 지웠다 다시 만들 때 기기가 하나만 남는지(가짜 SDK의 `readyPlayers`, 위험 6).

## 2. 발견 사항

| #   | 심각도 | 위치 | 내용 | 조치 |
| --- | ------ | ---- | ---- | ---- |

## 3. 확인 못 한 것

-

## 4. 결론
