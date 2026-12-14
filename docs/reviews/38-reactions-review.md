# Review 38: 반응 기록 (좋아요·싫어요·재생 시작과 끝)

- 대상 phase: [38-reactions.md](../phases/38-reactions.md)
- 리뷰 대상: 브랜치 `feat/85-reactions`, 기준 커밋 `35ea1f0` (phase의 구현 커밋)
- 리뷰 계획 커밋: `a74a091`
- 작성일: 2026-12-14
- 결과: 수정 후 통과

## 1. 리뷰 계획

### 1.1 변경 요약

`git diff dffd0eb..35ea1f0` 기준.

- `entities/recommendation`: `sendPlaybackEvent`(보내고 잊음, 위치 내림·0 아래는 0), `CandidateTrack.disliked`, `PlaybackEventType`·`PlaybackEventRequest`.
- `shared/lib/audio/use-segment-audio.ts`: `onStarted(위치)`(구간마다 한 번, 지금 요소의 첫 `playing`), `onEnded(위치)`, `position()`.
- `shared/lib/spotify`: `onStarted()`(재생 요청 성공), `onEnded(곡 길이 | null)`(마지막 상태의 `duration`), `position()`(`getCurrentState`), SDK 타입에 `duration`·`getCurrentState`.
- `pages/book-reader/lib/reactions.ts`: 좋아요·싫어요 대상 키, 누른 상태(`Marks`)를 응답 값보다 먼저 보는 `isLiked`·`isDisliked`, `afterDislike`(= `segmentFailed`).
- `pages/book-reader/model/use-scene-music.ts`: `started`(후보마다 한 번)·`completed`, D-73 이어 재생의 `started`, `like`·`dislike`·`undoDislike`, `liked`·`disliked`·`canUndoDislike`, 도착에서 되돌리기 비움.
- `pages/book-reader/ui/ReaderBottomBar.tsx`: 두 줄 막대, 좋아요·싫어요·되돌리기 버튼, 되돌린 뒤 포커스 이동과 알림.
- `app/mocks`: 반응 기록 핸들러(검증 400·404, `likes`·`dislikes` 상태), 위치 응답에 `liked`·`disliked`, 가짜 SDK의 `getCurrentState`·`duration`.
- 계획과 다른 점: 덮어쓰기를 응답을 고쳐 쓰는 대신 표시를 읽을 때 적용(phase 변경 기록). 되돌리기 포커스·알림을 더함.

### 1.2 완료 기준 확인 방법

| #   | 완료 기준                                                                                | 확인 방법                                                                 | 결과                                                                                                                                                              |
| --- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm test` 통과                            | 명령 실행                                                                 | 통과: `format:check`, `lint`, `typecheck`, `build`, `test`(382), `test:scripts`, `check:process` 모두 통과                                                        |
| 2   | 후보가 처음 소리를 낼 때 `started`가 한 번, 일시정지 뒤 다시 재생은 보내지 않음          | `use-segment-audio.test.ts`·`use-scene-music.test.ts`, 목 화면 요청 본문  | 통과: 테스트(첫 `playing`만, 다시 재생은 없음). 목 화면에서 구간 시작 55000의 후보가 `started` 55000으로 감                                                       |
| 3   | 구간 끝·지정 곡 끝에 `completed`                                                         | 테스트, 코드 읽기                                                         | 통과: 테스트(우리 음원 40000, 지정 곡 곡 길이). 지정 곡은 SDK가 마지막으로 준 `duration`                                                                          |
| 4   | 지정 곡 이어 재생에 새 후보 ID의 `started`                                               | `use-scene-music.test.ts` D-73 테스트                                     | 통과: D-73 테스트에서 `d5`의 `started`가 SDK 위치(73000)로 감                                                                                                     |
| 5   | 좋아요 토글이 `liked`/`unliked`를 보내고 같은 곡 후보(미리 받은 응답 포함)의 표시가 바뀜 | 테스트, 목 화면                                                           | 통과: 테스트(번갈아 보냄, 미리 받은 응답의 같은 곡도 좋아요). 목 화면에서 `aria-pressed` true, `unliked` 본문 확인                                                |
| 6   | 싫어요가 `disliked`를 보내고 재생 규칙 5번대로 다음 후보로                               | `reactions.test.ts`, 테스트, 목 화면(우리 음원·지정 곡)                   | 통과: `reactions.test.ts` 6건, 훅 테스트. 목 화면에서 우리 음원은 다음 구간, 지정 곡은 다음 지정 곡(Michelle)으로 넘어감                                          |
| 7   | 되돌리기가 다음 도착 전까지 보이고 `undisliked`, 곡은 그대로                             | 테스트, 목 화면                                                           | 통과: 테스트(되돌리기 뒤 곡 그대로, 도착에서 사라짐). 목 화면에서 `undisliked` 요청과 "싫어요를 되돌렸습니다" 알림, 포커스가 싫어요 버튼으로 옮김                 |
| 8   | `disliked: true` 후보에서 싫어요가 눌린 상태, 누르면 `undisliked`만                      | 테스트                                                                    | 통과: 훅 테스트(눌린 상태, `undisliked`만, 곡 그대로)                                                                                                             |
| 9   | 모든 반응의 `position_ms`가 곡 전체 기준 0 이상 정수                                     | `events.test.ts`, 목 화면 요청 본문과 위치 응답의 `segment.start_ms` 대조 | 통과: `events.test.ts`(내림, 음수는 0). 목 화면 본문이 모두 정수이고 시작 위치가 응답의 `segment.start_ms`와 같음                                                 |
| 10  | 반응 요청이 실패해도 재생과 표시가 그대로                                                | 테스트                                                                    | 통과: 훅 테스트(500에도 표시·재생 그대로). `sendPlaybackEvent`가 던지지 않음                                                                                      |
| 11  | 하단 막대가 곡 유무와 관계없이 같은 높이의 두 줄, 375px 지정 곡에서 겹치지 않음          | 목 화면에서 막대 높이·아랫줄 요소 위치 측정                               | 통과: 아랫줄은 `h-10` 고정이라 곡 유무와 관계없이 같은 높이(코드). 목 화면 막대 93px. 375px 지정 곡에서 버튼 40px ×4, 곡 이름 57px(잘림), 로고 90px가 겹치지 않음 |
| 12  | 버튼이 키보드로 눌리고 이름·`aria-pressed`가 맞음                                        | 코드, 목 화면 접근성 트리                                                 | 통과: 모두 `Button`이라 키보드로 눌림. 접근성 트리에서 "좋아요"·"싫어요 (다음 곡)"·"싫어요 되돌리기", 누른 상태 `aria-pressed`                                    |

### 1.3 공통 확인 항목

| 영역   | 확인할 것                                               | 확인 방법                         | 결과                                                                                                        |
| ------ | ------------------------------------------------------- | --------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| FSD    | 아래 레이어가 위 레이어를 import 하지 않는다            | `pnpm lint`(steiger), import 검색 | 통과: steiger 문제 없음. 새 import는 pages→entities·shared, shared 안에서만                                 |
| FSD    | 같은 레이어 슬라이스끼리 import 하지 않는다             | import 검색                       | 통과: 없음                                                                                                  |
| FSD    | 슬라이스 밖에서는 `index.ts`로만 import 한다            | import 검색                       | 통과: `@/entities/recommendation`(index에 `sendPlaybackEvent` 추가)                                         |
| 디자인 | 색은 의미 토큰만 쓴다                                   | `grep`                            | 통과: 새 색은 `text-brand-ink`뿐, hex·팔레트 없음                                                           |
| 디자인 | 라이트/다크 둘 다 깨지지 않는다                         | 화면 확인                         | 확인 못 함: 라이트만 화면 확인. 다크는 토큰이라 코드로만 봄(3절)                                            |
| 접근성 | 대비, 키보드, 아이콘 버튼 `aria-label`·`aria-pressed`   | 코드와 화면                       | 통과: 아이콘 버튼 모두 `aria-label`, 토글은 `aria-pressed`. 누른 하트는 `text-brand-ink`(크림 면 5.07 이상) |
| 상태   | 로딩·빈·에러 상태 (곡 없음, 반응 실패, Spotify 준비 중) | 코드와 화면                       | 통과: 곡 없으면 아랫줄 버튼 없이 높이만, 반응 실패는 표시 없음(계획), Spotify 준비 중 로딩은 그대로         |
| 보안   | 새 의존성 없음                                          | `package.json` diff               | 통과: `package.json` 변경 없음                                                                              |
| 보안   | 비밀값, 토큰이 코드나 커밋에 없다                       | diff 검색                         | 통과: diff에 토큰 값 없음(함수 이름만)                                                                      |
| TDD    | RED 커밋의 테스트가 테스트 계획과 완료 기준을 확인한다  | `c6aa034` diff 읽기               | 통과: `c6aa034`가 테스트 계획 9줄을 모두 담음. 리뷰 수정도 RED(`aaa068e`, `1fd3c94`) 뒤 고침                |
| TDD    | RED 실패 이유가 바라던 것이다                           | RED 커밋에서 `pnpm test`          | 통과: 모듈·함수 없음, 처리기 없음, 보내지 않음으로 23건 실패(`check:process` 8번 통과)                      |
| TDD    | 경계 사례(모두 싫어요, 위치 모름, 음수·소수 위치)       | 테스트 파일 읽기                  | 통과: 모두 싫어요→곡 없음, 위치 모름→후보 시작점, 소수·음수 위치, 곡 길이 모름→null, 응답 필드 없음         |

### 1.4 이번 변경에서 특히 볼 것

- 자동 재생이 막힌 지정 곡: 재생 요청이 204면 `started`를 보낸다. SDK가 `autoplay_failed`로 막아 소리가 안 나도 시작으로 기록될 수 있다.
- 싫어요로 곡이 없어지면(모두 싫어요) 싫어요 버튼이 사라져 포커스를 잃는다. 되돌리기도 같은 경우 포커스를 옮길 곳이 없다.
- `started` 중복 막기가 후보 ID 하나(`startedRef`)라 같은 후보를 다시 고르는 경우가 없는지(만료 후 `toggle`의 도착 등).
- 리더를 떠난 뒤 늦게 온 위치(`spotify.position()`)로 반응을 보내는 것: 보내도 무해한지.
- 하단 막대가 두 줄이 되며 쪽 나눔(geometry)이 막대 높이를 다시 재는지, 마지막 쪽 안내가 윗줄 높이를 바꾸는지.
- 가짜 SDK와 목 핸들러가 BE 계약(검증, 상태 반영)과 같은지.

## 2. 발견 사항

| #   | 심각도 | 위치                                           | 내용                                                                                                                                                              | 조치                                                                                                                                          |
| --- | ------ | ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | 중간   | `src/shared/lib/spotify/use-spotify-player.ts` | 재생 요청이 204면 바로 `started`를 알렸다. 자동 재생이 막혀(`autoplay_failed`) 소리가 나지 않아도 "실제로 재생된 후보"로 기록된다.                                | 고침: 그 곡이 재생 중(`paused: false`)이라는 상태가 처음 올 때 알린다. RED `aaa068e`, 수정 `26366a3`                                          |
| 2   | 중간   | `src/pages/book-reader/lib/reactions.ts`       | BE는 Epic 7을 아직 구현하지 않아(PR #31은 계약 문서만) 운영 응답에 `liked`·`disliked`가 없을 수 있다. 그러면 표시가 `undefined`가 되어 `aria-pressed`가 빠진다.   | 고침: 값이 `true`일 때만 누른 상태로 본다. RED `1fd3c94`, 수정 `b485696`. 반응 요청은 BE 구현 전까지 404이며 보내고 잊으므로 읽기에 영향 없음 |
| 3   | 낮음   | `src/pages/book-reader/ui/ReaderBottomBar.tsx` | 후보를 모두 싫어요로 넘기면 곡이 없어져 누른 싫어요 버튼이 사라지고 포커스를 잃는다. 그 상태에서 되돌리기를 눌러도 옮길 싫어요 버튼이 없다.                       | 그대로 둠: 후보를 모두 싫어요하는 경우가 드물고, 포커스는 문서 처음으로 돌아갈 뿐 조작은 막히지 않는다. 막대의 포커스 대상을 정리할 때 다룬다 |
| 4   | 낮음   | `src/pages/book-reader/ui/ReaderBottomBar.tsx` | 375px에서 지정 곡에 되돌리기까지 보이면 곡 이름 자리가 57px뿐이다.                                                                                                | 그대로 둠: 이름은 잘리고 `title`로 전체를 보이며, 되돌리기는 다음 쪽 넘김에서 사라진다                                                        |
| 5   | 낮음   | `src/shared/lib/spotify/use-spotify-player.ts` | 시작·곡 길이를 `current_track.uri`가 요청한 곡과 같을 때만 본다. Spotify가 곡을 다른 ID로 바꿔 틀면(relinking) 알리지 못한다. 곡 끝 감지(Phase 34)와 같은 한계다. | 그대로 둠: 운영에서 지정 곡의 `started`·`completed`가 오는지 확인한다                                                                         |

## 3. 확인 못 한 것

- 실제 Spotify SDK에서의 `started`·`completed`와 위치: 목의 가짜 SDK로만 확인했다. 운영 배포 뒤 확인한다.
- 실제 BE와의 연동: BE가 반응 기록을 아직 구현하지 않았다. 목 핸들러로만 확인했다.
- 다크 모드 화면: 의미 토큰만 써서 코드로만 봤다.
- 화면 낭독기로 실제로 읽히는지: 알림 영역의 문장만 DOM으로 확인했다.

## 4. 결론

수정 후 통과. 리뷰에서 고친 두 가지(지정 곡 시작을 재생 상태로 알림, 응답에 값이 없을 때의 표시)를 포함해 완료 기준을 모두 확인했다. 실제 SDK와 BE 연동은 BE Epic 7 구현과 운영 배포 뒤에 확인한다.
