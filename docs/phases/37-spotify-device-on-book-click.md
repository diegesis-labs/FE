# Phase 37: 책을 누르는 순간 Spotify 재생 기기 만들기, 사라진 기기 다시 만들기

- 상태: 리뷰 중
- 선행 phase: [36 Spotify 재생 요청이 404면 잠시 뒤 한 번 더](36-spotify-device-retry.md) (PR [#83](https://github.com/diegesis-labs/FE/pull/83) 머지). 같은 파일 `spotify-play`·`use-spotify-player`를 고친다.
- 관련 이슈: [#79](https://github.com/diegesis-labs/FE/issues/79)
- 브랜치: `feat/79-spotify-device-on-book-click`
- 계획 커밋: `b18c995`
- 구현 커밋: `e5b8b4f` (RED `3e17e08` → `153868e`, StrictMode RED `fae5523` → `e5b8b4f`), 리뷰 반영 `d092f00`
- 리뷰 문서: [37-spotify-device-on-book-click-review.md](../reviews/37-spotify-device-on-book-click-review.md) (리뷰 단계에서 작성)

## 목표

1. Spotify를 연결한 사용자가 책 목록에서 책을 누르면, 그 클릭 안에서 Web Playback SDK로 재생 기기를 만들고(`Spotify.Player` 생성·`connect`·`activateElement`) 리더가 그 기기를 이어받아 쓴다.
2. 리더에서 기기가 사라지면(SDK의 `not_ready`, 다시 보내도 "기기 없음") 기기를 다시 만들고, 준비되면 그 지정 곡을 다시 재생한다.
3. 지정 곡을 틀려는데 기기를 준비하는 동안(처음 만들기, 다시 만들기, 재생 요청을 보내는 중)에는 하단 막대에 "Spotify 준비 중" 로딩을 보인다. 지금은 그동안 아무 표시 없이 조용하다.

## 배경

- 지금은 리더가 화면에 뜬 뒤(`use-scene-music` → `useSpotifyPlayer`) 재생기를 만들고, `activateElement`는 쪽을 넘길 때에만 부른다. 첫 장면이 지정 곡이면 기기가 막 만들어진 순간에 재생 요청이 가서 404가 날 수 있다(2026-12-12 운영, 개발팀 회의록).
- Phase 36은 404면 1초 뒤 한 번 더 보낸다. 그래도 404면 그 후보를 건너뛰고, 기기가 사라진 것인지는 보지 않는다. SDK가 `not_ready`를 보내도 지금은 기기 ID만 지우고 다시 만들지 않아, 그 뒤의 지정 곡은 소리 없이 기다린다.
- 사용자 요청(2026-12-12): 책을 누르면 재생 기기를 만들 것, 기기가 삭제됐는지 확인해 삭제됐으면 다시 만들 것, 그동안 로딩 표시를 보일 것.
- 최신 회의록(2026-12-12 개발팀 회의)에 이 phase와 어긋나는 결정은 없다.

## 범위

### 하는 것

**A. 책을 누르는 순간 기기 만들기**

1. **책 목록에서 SDK를 미리 받아 둔다**: Spotify를 연결한 사용자(토큰 쿼리가 null이 아님)가 책 목록을 보면 SDK 스크립트(`sdk.scdn.co/spotify-player.js`)를 미리 불러 둔다. 클릭 안에서 SDK를 받기 시작하면 받는 동안 클릭(사용자 조작)이 끝나 `activateElement`를 그 안에서 부를 수 없기 때문이다.
2. **책을 누르면 기기를 만든다** (`prepareSpotifyDevice`): 연결한 사용자가 책 카드를 누르면 같은 클릭 처리기 안에서
   - SDK가 받아져 있으면 바로 `new Spotify.Player({ name: 'Diegesis', getOAuthToken })` → `connect()` → `activateElement()`.
   - SDK가 아직 없으면 받은 뒤에 만들고 `connect()` 한다(이때 `activateElement`는 클릭 밖이라 부르지 않는다. 쪽을 넘길 때 깨운다).
   - 이미 만들어 둔 기기가 있으면 새로 만들지 않고 `activateElement()`만 부른다.
   - 연결하지 않은 사용자는 아무것도 하지 않는다.
3. **리더가 그 기기를 이어받는다**: 리더의 `useSpotifyPlayer`는 만들어 둔 기기가 있으면 새로 만들지 않고 가져와 쓴다(`takeSpotifyDevice`). 기기 ID를 이미 받았으면(`ready`가 리더보다 먼저 옴) 그 ID로 바로 재생할 수 있다. SDK가 토큰을 물을 때는 리더가 넘긴 `getToken`을 쓴다. 가져간 뒤 자리는 비운다.
   - 만들어 둔 기기가 없으면(리더 주소로 바로 들어옴, 새로 고침) 지금처럼 리더가 만든다.
   - 리더를 떠나면 지금처럼 멈추고 연결을 끊는다. 다만 바로 끊지 않고 자리에 돌려놓았다가(`release`), 같은 차례 안에 다시 가져가지 않으면 그때 멈추고 끊는다. StrictMode처럼 떼었다 곧바로 다시 붙을 때 기기를 잃지 않게 하려는 것이다.
4. 이어받기는 리더에서만 한다(`prepared: true`). 책 목록의 "Spotify를 연결했습니다" 안내(`SpotifyResultNotice`)가 만드는 확인용 기기는 지금처럼 따로 만들고 따로 끊는다.

**B. 사라진 기기 다시 만들기**

5. **사라졌다고 보는 때**: 리더에서 (a) SDK가 `not_ready`를 보냈을 때, (b) 재생 요청이 Phase 36의 재시도 뒤에도 404일 때. `playTrack`의 결과에 `no_device`를 더해 (b)를 다른 실패(`unavailable`)와 나눈다.
6. **다시 만들기**: 앞 재생기를 끊고(`disconnect`) 새 재생기를 만들어 `connect()` 한다. 새 `ready`가 오면 그때 지정 곡을 틀려는 중이면(대상이 Spotify 곡이고 `playing`) 그 곡을 처음부터 다시 요청한다.
   - 새 `ready`를 `DEVICE_READY_TIMEOUT_MS`(10초) 안에 받지 못하거나, 재생이 한 번도 성공하지 못한 채 연달아 두 번 다시 만들었는데도 또 사라지면, 이 리더에서 Spotify를 쓸 수 없다고 본다(`onUnusable` → 지정 곡을 빼고 우리 음원으로, 지금의 Premium 아님과 같은 길). 재생이 성공하면 횟수를 0으로 돌린다.
   - 다시 만든 재생기는 사용자 조작 밖에서 만들어지므로 `activateElement`는 다음 쪽 넘김의 `activate`가 부른다. 자동 재생이 막히면 지금처럼 `autoplay_failed` → "음악 켜기"다.
   - 지정 곡을 틀려는 중이 아닐 때(우리 음원 재생 중, 곡 없음) 사라지면 바로 다시 만들어 둔다(다음 지정 곡을 위해). 이때 10초 안에 못 만들어도 Spotify를 끄지 않고, 다음에 지정 곡이 오면 그때 다시 만든다.

**C. 준비 중 로딩**

7. `useSpotifyPlayer`가 `pending`을 돌려준다: 대상이 Spotify 곡이고 `playing`인데, 기기가 아직 준비되지 않았거나(처음 만들기·다시 만들기) 재생 요청이 끝나지 않았을 때(Phase 36의 1초 기다림 포함) true.
8. 리더 하단 막대의 곡 줄(`MusicCredit`)에 `pending`이면 곡 이름 대신 작은 회전 아이콘(lucide `LoaderCircle`, `motion-safe:animate-spin`)과 "Spotify 준비 중"을 보인다. 낭독기에는 "Spotify를 준비하는 중입니다"를 한 번 알린다(기존 `aria-live` 영역). 곡 버튼(재생/일시정지)은 그대로 두어 준비 중에도 일시정지할 수 있다.
9. 책 목록에서는 로딩을 보이지 않는다. 책을 누르면 지금처럼 바로 리더로 가고, 기기를 준비하는 동안의 표시는 리더의 곡 줄이 맡는다.

### 하지 않는 것

- Spotify의 기기 목록 API(`GET /v1/me/player/devices`)로 기기가 있는지 묻기. 권한 `user-read-playback-state`가 필요한데, 지금 연결 권한(BE API.md 4.13절)에 없어 BE 변경과 사용자의 다시 연결이 필요하다. SDK 이벤트와 재생 요청의 404로 안다.
- 리더를 떠난 뒤에도 기기를 살려 두는 것(앱 전체에서 기기 하나를 계속 쓰기).
- 403이면 세션의 Spotify를 끄는 것, 크로스페이드.
- 목차·이어 읽기 등 책 목록 밖에서 리더로 들어가는 길. 그 길로 들어오면 지금처럼 리더가 기기를 만든다.

## 설계

### FSD 배치

| 레이어   | 슬라이스      | 세그먼트 | 만들거나 바꿀 것                                                                                                                 |
| -------- | ------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------- |
| shared   | —             | api      | `spotify-play.ts`: 재시도 뒤에도 404면 `no_device`                                                                               |
| shared   | —             | lib      | `spotify/spotify-device.ts`(새 파일): 만들어 둔 기기 하나를 모듈에 둔다. `prepareSpotifyDevice`, `takeSpotifyDevice`             |
| shared   | —             | lib      | `spotify/use-preload-spotify-sdk.ts`(새 파일): `enabled`면 `loadSpotifySdk()`를 불러 둔다(실패는 무시, 리더가 다시 시도)         |
| shared   | —             | lib      | `spotify/use-spotify-player.ts`: `prepared` 옵션(기본 false), 사라진 기기 다시 만들기, 10초 기다림, 연달아 두 번 제한, `pending` |
| entities | `book`        | ui       | `BookCard.tsx`: 빠뜨려도 되는 `onClick`(링크를 누를 때 함께 부름)                                                                |
| pages    | `book-list`   | ui       | `BookListPage.tsx`: 토큰 쿼리로 연결 여부를 보고, 연결했으면 SDK를 미리 받고 카드 클릭에서 `prepareSpotifyDevice`                |
| pages    | `book-reader` | model    | `use-scene-music.ts`: `useSpotifyPlayer`에 `prepared: true`, `pending`을 화면에 넘김                                             |
| pages    | `book-reader` | ui       | `ReaderBottomBar.tsx`: 곡 줄의 "Spotify 준비 중"과 회전 아이콘                                                                   |

- Effect와 타이머(10초 기다림)는 `shared` 안에만 둔다(`pages`에서 `useEffect`·타이머 금지). 책 목록은 `usePreloadSpotifySdk(enabled)`를 부르기만 한다.
- 모듈에 두는 기기는 한 번에 하나다. `prepareSpotifyDevice(getToken)`이 만들고, `takeSpotifyDevice()`가 재생기와 받아 둔 기기 ID, 토큰 함수를 바꿀 손잡이를 돌려주며 자리를 비운다. 기기의 `ready`·`not_ready`는 모듈이 먼저 받아 기기 ID를 적어 두므로, 리더가 늦게 와도 ID를 놓치지 않는다.
- 다시 만들기는 `useSpotifyPlayer` 안에서 한다. 재생기를 만드는 코드(이벤트 연결 포함)를 함수 하나로 모아 처음 만들기·이어받기·다시 만들기가 같이 쓴다.

### API

새 BE 호출 없음. 책 목록이 연결 여부를 알려고 토큰 쿼리(`POST /api/spotify/token`, 이미 리더가 쓰는 것)를 부른다. Spotify Web API는 지금의 재생 요청(`PUT /v1/me/player/play`)만 쓴다.

### 화면과 상태

| 상태                                         | 하단 막대 곡 줄                                      | 곡 버튼                    |
| -------------------------------------------- | ---------------------------------------------------- | -------------------------- |
| 지정 곡을 틀려는데 기기 준비 중·재생 요청 중 | 회전 아이콘 + "Spotify 준비 중", 낭독기에 한 번 알림 | 재생/일시정지(지금과 같음) |
| 지정 곡 재생 중                              | 지금처럼 "제목 · 아티스트"와 Spotify 로고            | 지금과 같음                |
| 다시 만들기 실패(10초, 연달아 두 번)         | 우리 음원 후보로 넘어감(지금의 Premium 아님과 같음)  | 지금과 같음                |
| 일시정지 중 기기 준비                        | 로딩 없음(소리를 바라지 않음). 다시 재생하면 로딩    | 지금과 같음                |

- 회전 아이콘은 `prefers-reduced-motion`이면 돌지 않는다(`motion-safe:`). 색은 지금 곡 줄과 같은 `text-muted-foreground`.
- 곡 줄 높이(16px)는 그대로다(본문 쪽 나누기가 바뀌지 않게).

### 새 의존성

없음. `LoaderCircle`은 이미 쓰는 `lucide-react`에 있다.

## 테스트 계획

| 바꿀 동작                                                                                              | 테스트 파일                                          | RED에서 실패할 이유      |
| ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------- | ------------------------ |
| 재시도 뒤에도 404면 `no_device`, 그 밖의 실패는 `unavailable`                                          | `shared/api/spotify-play.test.ts`                    | 지금은 `unavailable`     |
| SDK가 있으면 `prepareSpotifyDevice`가 같은 호출 안에서(기다림 없이) 재생기를 만들고 connect·activate   | `shared/lib/spotify/spotify-device.test.ts`          | 파일·함수 없음           |
| 이미 만든 기기가 있으면 새로 만들지 않고 activate만                                                    | 위와 같음                                            | 위와 같음                |
| SDK가 없으면 받은 뒤 만들고 connect(activate는 부르지 않음)                                            | 위와 같음                                            | 위와 같음                |
| `ready`가 먼저 오면 `takeSpotifyDevice`가 그 기기 ID를 돌려주고, 가져간 뒤에는 null                    | 위와 같음                                            | 위와 같음                |
| SDK가 토큰을 물으면 지금 주인이 넘긴 `getToken`을 쓴다                                                 | 위와 같음                                            | 위와 같음                |
| `enabled`면 SDK를 불러 두고, 아니면 부르지 않는다                                                      | `shared/lib/spotify/use-preload-spotify-sdk.test.ts` | 파일·훅 없음             |
| `prepared: true`면 만들어 둔 기기를 가져와 새로 만들지 않고, 받아 둔 기기 ID로 바로 재생 요청을 보낸다 | `shared/lib/spotify/use-spotify-player.test.ts`      | 옵션 없음, 새로 만듦     |
| `prepared`가 없으면 만들어 둔 기기가 있어도 가져가지 않는다                                            | 위와 같음                                            | 위와 같음                |
| `not_ready`면 앞 재생기를 끊고 새로 만들며, 새 `ready` 뒤 지정 곡을 다시 요청한다                      | 위와 같음                                            | 다시 만들지 않음         |
| 재생 요청이 `no_device`면 다시 만들고, 새 `ready` 뒤 같은 곡을 다시 요청한다                           | 위와 같음                                            | `onUnavailable`로 건너뜀 |
| 새 `ready`가 10초 안에 오지 않으면 `onUnusable`                                                        | 위와 같음                                            | 기다림 없음              |
| 재생 성공 없이 연달아 두 번 다시 만든 뒤 또 사라지면 `onUnusable`, 재생이 성공하면 횟수를 0으로        | 위와 같음                                            | 제한 없음                |
| 지정 곡이 아닐 때 사라지면 다시 만들어 두되, 10초 넘어도 `onUnusable`을 부르지 않는다                  | 위와 같음                                            | 다시 만들지 않음         |
| `pending`: 지정 곡을 틀려는데 기기 준비 전·재생 요청 중이면 true, 재생되거나 일시정지면 false          | 위와 같음                                            | `pending` 없음           |

시간은 `vi.useFakeTimers()`로 넘긴다. 책 목록의 클릭 연결(`BookListPage.tsx`, `BookCard.tsx`)과 곡 줄 로딩(`ReaderBottomBar.tsx`)은 TDD 대상이 아니다(`.tsx`). 리뷰에서 목 모드 화면으로 확인한다.

## 작업 단계

- [x] 1. 이 문서 승인 후 커밋·푸시
- [x] 2. 위 테스트를 쓰고 실패를 확인해 RED 커밋
- [x] 3. `spotify-play.ts`의 `no_device`, `spotify-device.ts`, `use-preload-spotify-sdk.ts` 구현
- [x] 4. `use-spotify-player.ts`: `prepared`, 다시 만들기, `pending` 구현
- [x] 5. `use-scene-music.ts`, `ReaderBottomBar.tsx`의 로딩, `BookCard`의 `onClick`, `BookListPage`의 미리 받기·클릭 연결
- [x] 6. `pnpm lint`, `pnpm typecheck`, `pnpm test` 통과 후 커밋·푸시
- [x] 7. 리뷰 계획 → 리뷰 → 결과

## 완료 기준

- [x] `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm test`, `pnpm test:scripts`, `pnpm check:process`가 통과한다.
- [x] SDK가 받아져 있으면 책 카드 클릭 처리기 안에서 재생기 생성·`connect`·`activateElement`가 모두 불린다(테스트, 목 화면).
- [x] 리더는 만들어 둔 기기를 이어받아 재생기를 하나만 쓴다(테스트, 목 화면).
- [x] 만들어 둔 기기가 없으면 리더가 지금처럼 만든다(기존 테스트).
- [x] 연결하지 않은 사용자는 책 목록에서 SDK를 받지 않고, 책을 눌러도 기기를 만들지 않는다(목 화면).
- [x] `not_ready`·`no_device`면 기기를 다시 만들고, 준비되면 그 지정 곡을 다시 요청한다(테스트).
- [ ] 10초 안에 준비되지 않거나 연달아 두 번 다시 만들어도 사라지면 우리 음원으로 넘어간다(테스트).
- [x] 지정 곡을 기다리는 동안 곡 줄에 "Spotify 준비 중"과 회전 아이콘이 보이고, 동작 줄이기 설정에서는 돌지 않는다(테스트의 `pending`, 목 화면).
- [ ] (실제) 머지·배포 뒤 운영에서 첫 장면의 지정 곡이 재생되고, 준비하는 동안 로딩이 보인다. 사용자 확인.

## 위험과 열린 질문

- 책을 눌렀는데 리더로 가지 않으면(뒤로 가기 등) 만들어 둔 기기가 연결된 채 남는다. 사용자의 Spotify 기기 목록에 "Diegesis"가 보일 수 있다. 다음에 책을 누르면 그 기기를 다시 쓰고, 리더를 떠날 때 끊는다.
- 연결한 사용자는 책 목록에 들어올 때마다 SDK 스크립트를 받는다(브라우저 캐시에 있으면 받지 않음).
- `not_ready`는 네트워크가 잠깐 끊겨도 온다. 그때마다 재생기를 새로 만들므로 기기 ID가 바뀐다. 재생 중이던 지정 곡은 처음부터 다시 시작한다(이어 재생 위치는 지키지 않음).
- 다시 만든 기기는 사용자 조작 밖에서 만들어져 브라우저가 자동 재생을 막을 수 있다. 그때는 지금처럼 "음악 켜기"가 나온다.
- 10초, 연달아 두 번은 운영에서 보고 다시 정할 수 있는 값이다.

## 변경 기록

- 2026-12-12: 작성
- 2026-12-12: 승인 전 사용자 요청으로 B(사라진 기기 다시 만들기)와 C(준비 중 로딩)를 더함
- 2026-12-12: 구현 중 계획 변경 - 목 화면(개발 서버, StrictMode)에서 리더가 이어받은 기기를 Effect 정리 때 끊고 새로 만드는 것을 봤다. 이어받는 리더는 정리할 때 기기를 바로 끊지 않고 돌려놓고(`release`), 같은 차례 안에 다시 가져가지 않으면 끊는다(A-3). 리더가 직접 만든 기기도 같은 손잡이(`createSpotifyDevice`)로 만든다
- 2026-12-12: 구현 중 계획 변경 - `ready`를 10초 기다리는 일(B-6)을 다시 만들 때뿐 아니라 처음 만들 때와 이어받았는데 기기 ID가 아직 없을 때에도 한다. 처음 만든 기기가 준비되지 않으면 지금까지는 지정 곡을 소리 없이 기다렸는데, 로딩(C)이 끝없이 보이지 않게 같은 규칙으로 우리 음원으로 넘어간다
