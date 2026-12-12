# Review 37: 책을 누르는 순간 Spotify 재생 기기 만들기, 사라진 기기 다시 만들기

- 대상 phase: [37-spotify-device-on-book-click.md](../phases/37-spotify-device-on-book-click.md)
- 리뷰 대상: 브랜치 `feat/79-spotify-device-on-book-click`, 기준 커밋 `e5b8b4f` (phase의 구현 커밋)
- 리뷰 계획 커밋: (1절까지 쓰고 커밋·푸시한 해시)
- 작성일: 2026-12-12
- 결과: 진행 중

## 1. 리뷰 계획

### 1.1 변경 요약

`git diff b18c995..e5b8b4f` 기준.

- `shared/api/spotify-play.ts`: 재시도 뒤에도 404면 `no_device`.
- `shared/lib/spotify/spotify-device.ts`(새 파일): 모듈에 기기 하나(`slot`)를 둔다. `createSpotifyDevice`(재생기 + 기기 ID 기록 + 토큰 처리기 바꾸기 + `release`), `prepareSpotifyDevice`(클릭 안에서 만들고 `connect`·`activateElement`), `takeSpotifyDevice`.
- `shared/lib/spotify/use-preload-spotify-sdk.ts`(새 파일): `enabled`면 SDK를 미리 받는다.
- `shared/lib/spotify/use-spotify-player.ts`: `prepared`면 이어받기, `not_ready`·`no_device`면 다시 만들기, `ready` 10초 기다림, 연달아 두 번 제한, `pending`, 정리 때 `release`.
- `entities/book/ui/BookCard.tsx`: `onClick`. `pages/book-list/ui/BookListPage.tsx`: 토큰 쿼리로 연결 여부, SDK 미리 받기, 카드 클릭에서 `prepareSpotifyDevice`.
- `pages/book-reader/model/use-scene-music.ts`: `prepared: true`, `spotifyPending`. `pages/book-reader/ui/ReaderBottomBar.tsx`: 곡 줄의 "Spotify 준비 중"과 회전 아이콘.
- 계획과 다른 점(phase 변경 기록에 적음)
  - StrictMode: 이어받은 기기를 정리 때 바로 끊지 않고 돌려놓았다가 같은 차례 안에 다시 가져가지 않으면 끊는다(`fae5523` RED → `e5b8b4f`).
  - 10초 기다림을 처음 만들 때와 기기 ID 없이 이어받았을 때에도 한다.

### 1.2 완료 기준 확인 방법

| #   | 완료 기준                                                                                                                     | 확인 방법                                                                                        | 결과 |
| --- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ---- |
| 1   | `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm test`, `pnpm test:scripts`, `pnpm check:process` 통과 | 명령 실행                                                                                        |      |
| 2   | SDK가 있으면 책 카드 클릭 처리기 안에서 재생기 생성·`connect`·`activateElement`                                               | `spotify-device.test.ts`, 목 화면(개발 서버)에서 재생기 생성자·메서드를 감싸 순서 기록           |      |
| 3   | 리더는 만들어 둔 기기를 이어받아 재생기를 하나만 쓴다                                                                         | 훅 테스트(prepared, StrictMode), 목 화면에서 클릭 뒤 재생기 수와 재생 요청의 `device_id`         |      |
| 4   | 만들어 둔 기기가 없으면 리더가 지금처럼 만든다                                                                                | 기존 훅 테스트, "만들어 둔 기기가 없으면" 테스트                                                 |      |
| 5   | 연결하지 않은 사용자는 SDK를 받지 않고 책을 눌러도 기기를 만들지 않는다                                                       | `use-preload-spotify-sdk.test.ts`, 목 화면에서 연결 안 함으로 클릭                               |      |
| 6   | `not_ready`·`no_device`면 기기를 다시 만들고 준비되면 그 지정 곡을 다시 요청한다                                              | 훅 테스트 "사라진 기기 다시 만들기" 묶음                                                         |      |
| 7   | 10초 안에 준비되지 않거나 연달아 두 번 다시 만들어도 사라지면 우리 음원으로 넘어간다                                          | 훅 테스트(10초, 두 번, 성공 뒤 0), `onUnusable` → `use-scene-music`의 `withoutSpotify` 경로 읽기 |      |
| 8   | 지정 곡을 기다리는 동안 "Spotify 준비 중"과 회전 아이콘, 동작 줄이기에서는 돌지 않음                                          | 훅 테스트의 `pending`, 목 화면(`connect`를 4초 늦춤)에서 곡 줄 확대, 코드의 `motion-safe:`       |      |
| 9   | (실제) 운영에서 첫 장면의 지정 곡이 재생되고 준비 중 로딩이 보인다                                                            | 사용자 확인                                                                                      |      |

### 1.3 공통 확인 항목

| 영역   | 확인할 것                                                                     | 확인 방법                            | 결과 |
| ------ | ----------------------------------------------------------------------------- | ------------------------------------ | ---- |
| FSD    | 아래 레이어가 위 레이어를 import 하지 않는다, 슬라이스끼리 import 하지 않는다 | `pnpm lint:fsd`, diff의 import       |      |
| FSD    | 슬라이스 밖에서는 `index.ts`로만 import 한다                                  | diff의 import                        |      |
| 규칙   | `pages`·`entities`에 `useEffect`·타이머가 없다                                | diff 검색                            |      |
| 디자인 | 색은 의미 토큰만, 아이콘은 디자인 시스템 6장(16px·20px, 선 1.5px)             | diff, `docs/design-system.md` 6장    |      |
| 디자인 | 곡 줄 높이(16px)가 그대로다                                                   | 코드(`h-4`), 목 화면                 |      |
| 접근성 | 준비 중을 낭독기에 알린다, 아이콘은 숨긴다, 동작 줄이기                       | 코드, 목 화면의 `aria-live` 문장     |      |
| 상태   | 준비 중·실패(우리 음원으로)·연결 안 함                                        | 1.2의 7, 8, 5                        |      |
| 보안   | 새 의존성 없음, 비밀값·토큰이 코드나 커밋에 없음                              | `package.json` diff, diff 검색       |      |
| TDD    | RED 커밋이 계획의 테스트를 담고 바라던 이유로 실패한다                        | `3e17e08`, `fae5523`에서 `pnpm test` |      |

### 1.4 이번 변경에서 특히 볼 것

- 모듈 상태(`slot`)가 테스트·화면 사이에 남는지: 리더를 떠난 뒤 돌려놓은 기기가 실제로 끊기는지, 다음 클릭이 그 기기를 다시 쓰지 않는지.
- 끊은 앞 재생기의 늦은 이벤트(`ready`, `not_ready`, `playback_error`)가 지금 상태를 바꾸지 않는지.
- `not_ready`가 잦을 때(네트워크) 다시 만들기가 끝없이 돌지 않는지. 지정 곡을 기다리지 않을 때는 세지 않는다.
- 책 목록이 토큰 쿼리를 부르면서 생기는 요청(연결하지 않은 사용자는 목록에 올 때마다 `POST /api/spotify/token` 404).
- `prepared`인 리더가 `onUnusable`로 꺼질 때 돌려놓은 기기가 끊기는지.

## 2. 발견 사항

| #   | 심각도 | 위치 | 내용 | 조치 |
| --- | ------ | ---- | ---- | ---- |

## 3. 확인 못 한 것

-

## 4. 결론
