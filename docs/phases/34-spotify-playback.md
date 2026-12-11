# Phase 34: Spotify 연결과 지정 곡 재생

- 상태: 진행 중
- 선행 phase: [33 위치 알림과 음악 재생](33-position-music.md) ([#78](https://github.com/diegesis-labs/FE/issues/78), PR [#80](https://github.com/diegesis-labs/FE/pull/80)). 같은 파일 `scene-music`·`use-scene-music`·`ReaderBottomBar`를 고친다. 이 문서는 먼저 커밋하고, 코드는 33이 머지된 `origin/main`을 합친 뒤 시작한다.
- 관련 이슈: [#79](https://github.com/diegesis-labs/FE/issues/79) (BE [Epic 6 #29](https://github.com/diegesis-labs/BE/issues/29), BE PR #30 머지)
- 브랜치: `feat/79-spotify-playback`
- 계획 커밋: (승인 후 이 문서만 커밋·푸시한 해시)
- 구현 커밋: (구현 완료 후 커밋 해시)
- 리뷰 문서: [34-spotify-playback-review.md](../reviews/34-spotify-playback-review.md) (리뷰 단계에서 작성)

## 목표

Spotify를 연결한 Premium 사용자는 본문에 직접 언급된 곡(지정 곡)이 있는 장면에서 그 곡을 Spotify로 듣는다. 연결하지 않았거나 Premium이 아니면 지금처럼 우리 음원을 듣는다.

## 배경

- Phase 33은 `designated` 후보를 건너뛰고 `embedding`만 재생했다. BE는 Spotify 연결·토큰·끊기를 PR #30으로 머지했다 (API.md 4.13절).
- 재생 규칙은 API.md 4.7절 "프론트엔드의 재생 규칙" 1·2·4번과 4.13절 "프론트엔드가 지정 곡을 재생하는 방법"이다. 결정은 BE DECISIONS.md D-67(연결은 선택), D-69(출처 표시와 곡 링크, 끊으면 Spotify 정보를 남기지 않음), D-70·D-72(재생할 수 없으면 다음 후보, Embed·미리듣기는 쓰지 않음), D-73(끝난 지정 곡의 ID를 계속 보냄, 같은 곡이면 이어 재생).
- 앱은 Spotify Personal 등급이라 등록된 다섯 명만 연결할 수 있고, 곡 전체 재생은 Premium만 된다. 이 조건은 BE·FE가 바꿀 수 없다.
- 최신 회의록(2026-12-02 팀장회의, 2026-12-10 AI 결정)에 이 phase와 어긋나는 결정은 없다.

## 범위

### 하는 것

**A. 연결과 끊기**

1. 홈 헤더에 `Spotify` 버튼을 두고, 누르면 작은 창(popover)에 연결 상태와 버튼을 보인다.
   - 연결 안 됨: "지정 곡을 Spotify로 들으려면 연결하세요" + `Spotify 연결`
   - 연결됨: "Spotify에 연결했습니다" + `연결 끊기`
   - 상태는 창을 열 때 `POST /api/spotify/token`으로 안다 (200 연결, `404 SPOTIFY_NOT_CONNECTED` 연결 안 됨). 연결만 묻는 경로는 없다(4.13절).
2. `Spotify 연결`은 `POST /api/spotify/connect`로 받은 `authorization_url`로 화면을 옮긴다(`window.location.href`, 고치지 않음).
3. `연결 끊기`는 `DELETE /api/spotify/connection` 뒤 메모리의 토큰을 버리고, 재생 중인 Spotify 곡을 멈춘다.

**B. 연결 결과 안내 (홈 `/?spotify=`)**

4. `connected`: 곧바로 재생 기기를 만들어 본다. `ready`면 "Spotify를 연결했습니다. 지정 곡이 있는 장면에서 Spotify로 재생합니다.", `account_error`면 "Spotify Premium 계정이 아니어서 지정 곡을 재생할 수 없습니다. 연결은 그대로 두었습니다." 기기를 만드는 동안은 "연결을 확인하는 중입니다."
5. `not_registered`: "이 Spotify 계정은 앱에 등록되어 있지 않아 지정 곡을 들을 수 없습니다." `failed`: "Spotify를 연결하지 못했습니다. 다시 연결해 주세요." `denied`: 안내하지 않는다.
6. 안내는 로그인 화면의 안내 모양(`role="alert"`는 실패만, 성공은 `role="status"`)으로 책 목록 위에 보이고, 닫기 버튼이 있다. 읽은 뒤 주소의 `spotify` 쿼리는 `replace`로 지운다(새로고침에 다시 뜨지 않게).

**C. 재생 기기 (`shared/lib/spotify`)**

7. Web Playback SDK 스크립트(`https://sdk.scdn.co/spotify-player.js`)는 연결한 사용자에게만, 처음 필요할 때 한 번 불러온다.
8. `Spotify.Player`의 `getOAuthToken`은 토큰 쿼리에서 값을 꺼내 준다. 토큰은 메모리(TanStack Query 캐시)에만 두고 `expires_at` 5분 전이 지나면 다시 받는다. `localStorage`에 두지 않는다.
9. `ready`의 `device_id`로 재생한다: `PUT https://api.spotify.com/v1/me/player/play?device_id=…` 본문 `{ uris: ["spotify:track:{id}"], position_ms: 0 }`. `204`면 재생, `403`이면 재생할 수 없는 계정, `401`이면 토큰을 다시 받아 한 번 더 보낸다.
10. 곡이 끝난 것은 `player_state_changed`로 안다(아래 설계). 리더를 떠나면 멈추고 `disconnect()`한다.
11. 연결했어도 `account_error`·`initialization_error`(모바일 브라우저 등 SDK가 지원하지 않는 환경)·`authentication_error`가 오면 그 리더에서는 Spotify를 쓸 수 없는 것으로 본다(연결하지 않은 사용자와 같다, 4.13절).

**D. 재생 규칙 (`lib/scene-music.ts`, 4.7절)**

12. `play`를 받으면, Spotify를 쓸 수 있으면 `designated`를 목록 순서대로 먼저 고른다. 재생할 수 없으면(재생 요청 `403`·`playback_error`) 다음 `designated`, 모두 안 되면 `embedding` 가운데 무작위 하나. Spotify를 쓸 수 없으면 Phase 33과 같다.
13. 지정 곡은 처음부터 한 번 재생하고 끝나면 멈춘다. 다음 후보를 잇지 않는다.
14. 끝까지 재생한 지정 곡은 다음 `play`를 받을 때까지 그 `recommendation_id`를 계속 보낸다(D-73, 상태 `finished`). 그래서 같은 장면에서는 `keep`이 와서 다시 나오지 않는다. `embedding` 구간이 끝나면 지금처럼 `null`을 보낸다.
15. 지정 곡이 아직 재생 중일 때 `play`가 오고, 고른 후보가 같은 곡(`designated`이고 `spotify_track_id`가 같음)이면 멈추지 않고 이어 재생하며, 이후에는 새 `recommendation_id`를 보낸다(D-73).
16. Spotify 곡과 우리 음원을 동시에 틀지 않고, 앞의 것을 멈춘 뒤 다음 것을 시작한다(4번 규칙). 크로스페이드하지 않는다.

**E. 하단 막대**

17. 지정 곡을 재생하는 동안 곡 줄에 "제목 · 아티스트"와 그 곡의 Spotify 주소(`https://open.spotify.com/track/{id}`)로 가는 링크 `Spotify에서 열기`(새 탭, `rel="noopener noreferrer"`)를 보이고, 출처는 Spotify 전체 로고(아이콘과 글자)로 밝힌다(D-69, Spotify 디자인 가이드). 로고는 폭 70px(가이드의 최소), 다크 테마는 흰 로고·라이트 테마는 검은 로고(가이드가 허용하는 색만, 바꿔 칠하지 않음)이고, 곡 줄 오른쪽 빈 자리를 지정 곡 동안 넓혀 둔다. 쪽수가 가운데에 오도록 왼쪽 곡 버튼 자리도 같이 넓힌다. 재생/일시정지 버튼과 막대 높이 56px은 Phase 33과 같다.
18. `finished`(끝난 지정 곡)는 곡이 없는 것처럼 버튼과 표기를 비운다. 알림 문장도 지운다.

**F. 자동 재생**

19. 쪽을 넘기는 처리기 안에서 `player.activateElement()`를 부른다(SDK가 사용자 조작 안에서 요구). `autoplay_failed`가 오면 Phase 33의 `blocked`와 같게 `음악 켜기`를 보이고, 누르면 `activateElement()` 뒤 다시 재생한다.

**G. CSP와 설정**

20. `deploy/nginx/snippets/csp.conf`: `script-src`와 `frame-src`에 `https://sdk.scdn.co`, `connect-src`에 `https://api.spotify.com`. `docs/architecture.md` 5장 표도 고친다.
21. 로컬에서 실제 Spotify를 쓸 때는 `http://127.0.0.1:5173`으로 연다(Spotify가 `localhost`를 받지 않음, 4.13절). `docs/architecture.md`의 로컬 실행 절에 적는다.

**H. 목 API**

22. `POST /api/spotify/connect`는 목의 콜백 주소를 `authorization_url`로 주고, 그 주소가 `/?spotify=connected`로 보낸다. `POST /api/spotify/token`은 연결 상태에 따라 200/404, `DELETE /api/spotify/connection`은 204. 연결 상태는 `localStorage`(`diegesis-mock-spotify`)에 두고 정리 키 목록에 더한다.
23. 가짜 SDK: 목이 켜지면 `app/mocks`가 `window.Spotify.Player`를 가짜로 둔다. `ready`를 보내고, 재생 요청(MSW가 받는 `api.spotify.com`의 `PUT`)을 받으면 곡 길이(목 곡 30초) 뒤 끝 상태를 보낸다. 소리는 내지 않는다.
24. 시나리오: `spotify-free`(연결했지만 `account_error`), `spotify-autoplay`(첫 재생에 `autoplay_failed`), `spotify-unavailable`(재생 요청 `403`).

### 하지 않는 것

- 좋아요·싫어요와 반응 기록(Epic 7, 4.8절). `designated` 후보의 반응도 그때 정한다(API.md 5절).
- 크로스페이드, 음량 조절, 곡 안 위치 옮기기.
- Spotify Embed(iframe)와 미리듣기(D-72).
- 모바일 브라우저에서 Spotify 재생. Web Playback SDK가 지원하지 않아서 C-11대로 우리 음원을 쓴다.
- 위치 알림 묶어 보내기(API.md 5절 첫 항목). Phase 33의 "정한 순간에만"으로 이미 줄였다.

## 설계

### FSD 배치

| 레이어   | 슬라이스              | 세그먼트 | 만들거나 바꿀 것                                                                                                                                                                                  |
| -------- | --------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| shared   | —                     | lib      | `spotify/load-sdk.ts`(스크립트 한 번), `spotify/use-spotify-player.ts`(기기·이벤트·재생·멈춤·activate), (Web API `PUT`은 `shared/api/spotify-play.ts`)                                            |
| entities | `spotify`(새)         | api      | `spotifyTokenQuery`(200 → 토큰, 404 → `null`), `connectSpotify`, `disconnectSpotifyMutation`, 쿼리 키                                                                                             |
| shared   | —                     | lib      | `router/use-take-search-param.ts`: 주소의 쿼리 값을 한 번 읽고 `replace`로 지운다 (B-6, 제품 레이어는 Effect를 쓸 수 없음)                                                                        |
| shared   | —                     | brand    | `spotify-full-logo-on-dark.svg`(흰 로고), `spotify-full-logo-on-light.svg`(검은 로고), `index.ts`: Spotify 디자인 가이드의 전체 로고("Download Full Logo" zip의 RGB SVG 두 개를 고치지 않고 넣음) |
| features | `spotify-connect`(새) | ui, lib  | `SpotifyMenu`(헤더 버튼과 창), `SpotifyResultNotice`(홈 안내), `lib/result.ts`(쿼리 값 → 안내 종류)                                                                                               |
| widgets  | `header`              | ui       | `SpotifyMenu`를 테마 버튼 앞에                                                                                                                                                                    |
| pages    | `book-list`           | ui       | 목록 위에 `SpotifyResultNotice`                                                                                                                                                                   |
| pages    | `book-reader`         | lib      | `scene-music.ts`: `designated` 고르기, `finished`, 같은 곡 이어 재생, 재생 실패 넘기기                                                                                                            |
| pages    | `book-reader`         | model    | `use-scene-music.ts`: 두 재생기(우리 음원, Spotify)를 하나만 켜기, `activate`, `use-reader.ts`: 넘김에서 `activate`                                                                               |
| pages    | `book-reader`         | ui       | `ReaderBottomBar.tsx`: 출처 `Spotify`와 `Spotify에서 열기`                                                                                                                                        |
| app      | —                     | mocks    | `spotify.ts`(연결 상태, 가짜 SDK), 핸들러, 시나리오, 정리 키                                                                                                                                      |
| (배포)   | —                     | —        | `deploy/nginx/snippets/csp.conf`                                                                                                                                                                  |

- 결과 안내와 메뉴는 연결이라는 사용자 동작이라 `features`에 둔다. 연결 상태와 토큰은 리더도 쓰므로 `entities/spotify`에 둔다.
- `shared/lib/spotify`는 비즈니스를 모르는 SDK 감싸기다. 토큰은 함수로 받는다.

### 재생 상태 (`lib/scene-music.ts`)

Phase 33의 `MusicState`에 지정 곡을 더한다.

| 상태       | 뜻                                          | 보내는 ID       |
| ---------- | ------------------------------------------- | --------------- |
| `idle`     | 곡 없음                                     | `null`          |
| `playing`  | 재생 중 (`embedding` 또는 `designated`)     | 그 후보의 ID    |
| `paused`   | 사용자가 멈춤                               | 그 후보의 ID    |
| `blocked`  | 자동 재생이 막힘                            | 그 후보의 ID    |
| `finished` | 지정 곡을 끝까지 재생함 (D-73). 소리는 없다 | 그 지정 곡의 ID |

- `applyResponse(state, response, { spotify, random })`: `spotify`가 `false`면 `designated`를 고르지 않는다. 같은 곡 이어 재생은 여기서 판단해 후보만 바꾼다(소리를 끊지 않음).
- `segmentEnded`: `designated`면 `finished`, `embedding`이면 `idle`. `segmentFailed`: 다음 `designated` → `embedding` → `idle`.
- 어느 재생기를 쓸지는 후보의 `selection_reason`이 정한다. `segmentTarget`(우리 음원)과 `spotifyTarget`(Spotify 곡)을 각각 계산해, 한쪽이 있으면 다른 쪽은 `null`이다.

### Spotify 재생기 (`shared/lib/spotify/use-spotify-player.ts`)

- 입력: `enabled`(연결했고 토큰이 있음), `getToken()`, 원하는 대상 `{ trackId, playing } | null`, 콜백(`onEnded`, `onUnavailable`, `onBlocked`, `onAccountError`).
- `trackId`가 바뀌면 `play-track`으로 처음부터 재생, `playing`이 `false`면 `pause()`, 다시 `true`면 `resume()`. 같은 `trackId`로 후보만 바뀌면 아무것도 하지 않는다(D-73 이어 재생).
- 곡 끝: `player_state_changed`에서 재생 중이던 곡이 `paused`이고 `position`이 0이며 `track_window.previous_tracks`에 그 곡이 있으면 끝으로 본다. 사용자가 멈춘 것과 구별하려고 우리가 `pause()`를 부른 직후의 상태는 끝으로 보지 않는다.
- `activate()`: `player.activateElement()`. 넘김·`음악 켜기` 처리기에서 부른다.
- 언마운트: `pause()`·`disconnect()`. `useEffect`는 여기(`shared/lib`)에만 있다.

### 위치 알림과의 관계

- Phase 33의 "정한 순간"은 그대로다. `finished`는 재생 상태가 바뀌는 순간이지만 보낼 ID가 같아서 다시 미리 받지 않는다. `embedding` 구간 끝·실패 때만 지금처럼 `null`로 다시 미리 받는다.
- 미리 받은 응답을 쓸지(`canUsePrefetched`)는 `designated` 후보의 주소 만료를 보지 않는다(주소가 없다).

### API

| 경로                                    | 쓰는 곳                       | 메모                                                                 |
| --------------------------------------- | ----------------------------- | -------------------------------------------------------------------- |
| `POST /api/spotify/connect`             | 헤더 창 `Spotify 연결`        | `authorization_url`로 화면 이동                                      |
| `GET /api/spotify/callback`             | (BE, 프록시가 넘김)           | FE는 부르지 않는다. 결과는 `/?spotify=…`                             |
| `POST /api/spotify/token`               | 헤더 창 상태, 리더, 결과 확인 | 200 `{access_token, expires_at}`, 404, 502                           |
| `DELETE /api/spotify/connection`        | 헤더 창 `연결 끊기`           | 204                                                                  |
| `PUT api.spotify.com/v1/me/player/play` | 리더                          | Spotify Web API. `apiClient`가 아니라 `shared/lib/spotify`의 `fetch` |

- `502 BAD_GATEWAY`는 그 리더에서 Spotify를 쓸 수 없는 것으로 보고, 헤더 창에는 "Spotify 상태를 확인하지 못했습니다"와 다시 시도를 보인다.
- `api.spotify.com` 호출은 우리 BE가 아니어서 `apiClient`(쿠키, 우리 오류 형식)를 쓰지 않는다. CLAUDE.md의 "BE 호출은 `apiClient`" 규칙의 대상이 아니다.

### 화면과 상태

| 곳         | 상태                       | 보이는 것                                                 |
| ---------- | -------------------------- | --------------------------------------------------------- |
| 헤더 창    | 확인 중                    | "연결 상태를 확인하는 중입니다." (`role="status"`)        |
| 헤더 창    | 연결 안 됨 / 연결됨 / 실패 | 위 A-1, `502`면 다시 시도                                 |
| 홈         | `?spotify=…`               | 위 B                                                      |
| 리더 곡 줄 | 지정 곡 재생·일시정지·막힘 | 버튼 + "제목 · 아티스트" + `Spotify` + `Spotify에서 열기` |
| 리더 곡 줄 | `finished`                 | 비움                                                      |

색은 의미 토큰만, 문구는 한국어다. `Spotify`는 고유명사라 그대로 쓴다.

### 새 의존성

없음. SDK는 Spotify가 주는 스크립트를 실행 중에 불러온다(npm 패키지가 아님). SDK 타입은 `shared/lib/spotify/spotify-sdk-types.ts`에 필요한 만큼 직접 적는다(`@types/spotify-web-playback-sdk`를 받지 않음).

## 테스트 계획

| 바꿀 동작                                                                                                                                                                | 테스트 파일                                       | RED에서 실패할 이유 |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------- | ------------------- |
| `play`: Spotify를 쓸 수 있으면 `designated`를 목록 순서대로 먼저, 쓸 수 없으면 `embedding`                                                                               | `pages/book-reader/lib/scene-music.test.ts`       | 인자 없음           |
| 지정 곡 끝 → `finished`(ID 유지), 우리 음원 끝 → `idle`. 지정 곡 실패 → 다음 `designated` → `embedding`                                                                  | `pages/book-reader/lib/scene-music.test.ts`       | 상태 없음           |
| 지정 곡 재생 중 `play`의 고른 후보가 같은 곡이면 후보만 바꾸고 재생은 그대로                                                                                             | `pages/book-reader/lib/scene-music.test.ts`       | 판단 없음           |
| `spotifyTarget`·`segmentTarget`은 한쪽만 있다. `canUsePrefetched`는 `designated`의 주소를 보지 않는다                                                                    | `pages/book-reader/lib/scene-music.test.ts`       | 함수 없음           |
| 토큰: 200이면 토큰, 404면 `null`, 만료 5분 전이 지나면 다시 받는다                                                                                                       | `entities/spotify/api/token.test.ts`              | 파일 없음           |
| 연결: `authorization_url`로 화면을 옮긴다. 끊기: `DELETE` 뒤 토큰 캐시를 지운다                                                                                          | `entities/spotify/api/connection.test.ts`         | 파일 없음           |
| 쿼리 값을 한 번 읽고 주소에서 `replace`로 지운다. 다른 쿼리는 남긴다                                                                                                     | `shared/lib/router/use-take-search-param.test.ts` | 파일 없음           |
| 결과 쿼리 → 안내 종류 (`connected`·`not_registered`·`failed`·`denied`·모르는 값)                                                                                         | `features/spotify-connect/lib/result.test.ts`     | 파일 없음           |
| SDK 스크립트는 한 번만 넣는다. 이미 `window.Spotify`가 있으면 넣지 않는다                                                                                                | `shared/lib/spotify/load-sdk.test.ts`             | 파일 없음           |
| 재생 요청: 본문과 `device_id`, `204` 성공, `403` 재생 불가, `401`이면 토큰을 다시 받아 한 번 더                                                                          | `shared/api/spotify-play.test.ts`                 | 파일 없음           |
| 재생기: `ready`의 기기로 재생, 같은 곡이면 다시 재생하지 않음, 끝 상태 판단, 우리가 멈춘 것은 끝이 아님, `autoplay_failed`·`account_error` 알림, 언마운트에 `disconnect` | `shared/lib/spotify/use-spotify-player.test.ts`   | 파일 없음           |
| 리더: Spotify를 쓸 수 있으면 지정 곡을 Spotify로, 그동안 우리 음원은 멈춤. 지정 곡이 끝나면 같은 ID로 다음 요청을 보냄                                                   | `pages/book-reader/model/use-scene-music.test.ts` | 연결 없음           |
| 리더: 넘김에서 `activate`를 부른다                                                                                                                                       | `pages/book-reader/model/use-reader.test.ts`      | 부르지 않음         |

- 가짜 SDK는 테스트에서 `window.Spotify`를 대역으로 둔다. `api.spotify.com`·우리 BE 응답은 `vi.stubGlobal('fetch', …)`.
- 화면(`.tsx`)과 목(`app/mocks`)은 TDD 대상이 아니라 리뷰에서 직접 확인한다.

## 작업 단계

- [x] 1. `origin/main`(Phase 33 머지)을 합친다
- [x] 2. `entities/spotify` 테스트 → RED 커밋 → 구현
- [x] 3. `shared/lib/spotify` 테스트 → RED 커밋 → 구현
- [x] 4. `lib/scene-music` 테스트 → RED 커밋 → 구현
- [x] 5. `model/use-scene-music`, `use-reader` 테스트 → RED 커밋 → 구현
- [x] 6. `features/spotify-connect` `lib/result` 테스트 → RED 커밋 → 구현, 메뉴·안내 화면, 헤더·홈에 붙이기
- [x] 7. `ReaderBottomBar`에 출처와 링크
- [x] 8. 목(연결 상태, 가짜 SDK, 핸들러, 시나리오, 정리 키)
- [x] 9. CSP, `docs/architecture.md`(구조, CSP 표, 목, 로컬 127.0.0.1)
- [x] 10. 화면 확인(목, Brave): 연결·결과 안내·끊기, 장면 2에서 지정 곡 → 끝 → 같은 장면 넘김에 다시 안 나옴, 다른 장면에서 우리 음원, 시나리오 셋
- [ ] 11. 실제 Spotify 확인(사용자, 등록된 Premium 계정, 127.0.0.1:5173, 로컬 BE)
- [x] 12. `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm test`

## 완료 기준

- [x] `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm test`가 통과한다.
- [x] (목) 헤더 창에서 연결하면 홈에 "연결했습니다"가 뜨고, 새로고침하면 사라진다. 끊으면 창이 "연결 안 됨"이 된다.
- [x] (목) `not_registered`·`failed`·`spotify-free`에서 각 안내가 뜬다. `denied`는 아무것도 뜨지 않는다.
- [x] (목) 연결한 채 장면 2에 가면 첫 `designated`가 Spotify로 재생되고, 우리 음원은 나오지 않는다. 곡 줄에 `Spotify`와 `Spotify에서 열기`가 보인다.
- [x] (목) 지정 곡이 끝나면 곡 줄이 비고, 같은 장면에서 넘기면 끝난 곡의 ID를 보내 `keep`을 받는다. 다른 장면으로 가면 그 장면의 곡이 나온다.
- [x] (목) 연결하지 않았거나 `spotify-free`·`spotify-unavailable`이면 장면 2에서 `embedding`이 재생된다. 네트워크에 SDK 스크립트 요청이 연결하지 않은 사용자에게는 없다.
- [x] (목) `spotify-autoplay`에서 `음악 켜기`가 보이고 누르면 재생된다.
- [x] 리더를 떠나면 Spotify 곡이 멈춘다. 토큰이 `localStorage`·`sessionStorage`에 없다.
- [x] 배포 CSP에 `sdk.scdn.co`(script, frame)와 `api.spotify.com`(connect)이 있다.
- [ ] (실제) 등록된 Premium 계정으로 연결하고 지정 곡이 있는 장면에서 그 곡이 Spotify로 처음부터 재생되고 끝나면 멈춘다. (사용자 확인)
- [x] 색은 의미 토큰만, 문구는 한국어다.

## 위험과 열린 질문

1. **곡 끝 판단.** SDK에는 "곡이 끝남" 이벤트가 없어 `player_state_changed`의 모양으로 판단한다. 실제 Spotify에서 끝 상태의 모양을 11단계에서 확인하고, 다르면 판단을 고친다.
2. **자동 재생.** 책 목록의 클릭은 SDK가 만들어지기 전이라 `activateElement`를 부를 수 없다. 책을 연 첫 장면의 지정 곡은 `autoplay_failed`로 막힐 수 있고, 그때는 `음악 켜기`가 받는다. 두 번째 넘김부터는 넘김 처리기에서 깨운다.
3. **실제 확인은 사용자만.** Personal 등급이라 등록된 Premium 계정이 있어야 한다. 이 환경에서는 목으로만 확인할 수 있다.
4. **출처 표시 방식.** API.md는 "Spotify가 출처임을 표시하고 곡 링크"까지 정했다. Spotify 디자인 가이드가 로고를 요구하는지 확인하고, 필요하면 로고 파일을 더하는 일을 리뷰에서 정한다(이 계획은 글자 `Spotify`).
5. **연결 상태 확인 비용.** 상태를 묻는 경로가 토큰 발급뿐이라 헤더 창을 열 때마다 BE가 Spotify에 토큰을 요청한다. 쿼리 캐시로 만료 5분 전까지 다시 부르지 않는다.
6. **StrictMode.** 개발에서 재생기가 두 번 만들어졌다 지워진다. `disconnect` 뒤 다시 `connect`해도 기기가 하나로 남는지 확인한다.

## 변경 기록

- 2026-12-11: 작성
- 2026-12-11: 사용자 검토 — 연결 버튼은 홈 헤더의 `Spotify` 창, 출처 표시는 글자 `Spotify`(로고는 리뷰에서 확인), 실제 Spotify 확인은 사용자가 한다. 상태 `승인됨`
- 2026-12-11: 계획 변경 — 3단계 구현 중. Spotify Web API 재생 요청(`play-track`)을 `shared/lib/spotify`가 아니라 `shared/api/spotify-play.ts`에 둔다. `fetch`는 `shared/api`에서만 쓸 수 있다(가드레일). 테스트도 옮겨 RED를 다시 커밋했다(`981cf95`). 상태 `진행 중`
- 2026-12-11: 계획 변경 — 6단계 시작 전. 홈 안내가 읽은 `spotify` 쿼리를 지우려면 렌더 뒤에 주소를 바꿔야 하는데 `features`에서는 Effect를 쓸 수 없다. `shared/lib/router/use-take-search-param.ts`(값을 한 번 읽고 `replace`로 지움)를 더하고 테스트 계획에 넣는다. B-4의 `account_error` 문구는 재생기가 `initialization_error`·SDK 실패도 같은 "쓸 수 없음"으로 알리므로 "Spotify Premium 계정이 아니거나 이 브라우저에서 재생할 수 없어 지정 곡을 재생할 수 없습니다. 연결은 그대로 두었습니다."로 넓힌다. 1~5단계 체크
- 2026-12-11: 10단계 화면 확인 중 `spotify-free`에서 지정 곡이 소리 없이 남는 것을 찾았다. 토큰을 확인한 뒤 도착 응답이 오기 전에 `account_error`가 오면, 응답을 적용할 때 지난 "쓸 수 있음" 값을 썼다. 적용하는 순간에 다시 보게 고쳤다(RED `a135820` → `b64774e`). 6~10·12단계 체크. 11단계(실제 Spotify)는 사용자 확인을 기다린다.
- 2026-12-11: 리뷰([34-spotify-playback-review.md](../reviews/34-spotify-playback-review.md)). 발견 5건 가운데 4건 고침(`d5e418e`, `7ca4d08` → `0cbce0d`). 완료 기준 가운데 실제 Spotify 확인(사용자)과 로고 결정(리뷰 발견 1)이 남아 상태는 `진행 중`이다.
- 2026-12-11: 계획 변경 — 리뷰 발견 1. Spotify 디자인 가이드가 재생 중인 Spotify 콘텐츠의 출처를 로고로 밝히라고 해서(파트너 통합은 전체 로고, 최소 70px), 사용자 결정으로 글자 `Spotify` 대신 공식 전체 로고를 넣는다(E-17). 로고 zip(약 5.5MB)은 사용자 허락을 받고 받았고, 흰색·검은색 RGB SVG 두 개만 `shared/assets/spotify`에 넣는다. 링크 문구는 가이드가 영어 문구만 적고 번역을 말하지 않아 우리 문구 규칙대로 `Spotify에서 열기`를 유지한다.
- 2026-12-11: 계획 변경 — 로고를 넣으며 바꾼 것. (1) Steiger가 `assets` 세그먼트를 받지 않고 린트가 파일 이름의 `black`·`white`를 색 클래스로 읽어, 로고를 `shared/brand`에 배경 기준 이름(`on-dark`·`on-light`)으로 두고 `index.ts`로 내보낸다. 파일 내용은 받은 그대로다. (2) 390px 폭에서 곡 이름이 0px로 줄고 링크 글자가 로고와 겹쳐서, 곡 줄의 `Spotify에서 열기` 글자를 빼고 로고 자체를 그 곡으로 가는 링크(`aria-label="Spotify에서 열기 (새 탭)"`, 누르는 자리 90×40px)로 만든다. 좁은 화면(`md` 미만)에서는 왼쪽 곡 버튼 자리를 넓히지 않는다(`ff40181`).
