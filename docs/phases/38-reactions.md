# Phase 38: 반응 기록 (좋아요·싫어요·재생 시작과 끝)

- 상태: 리뷰 중 (BE 반응 기록 구현과 운영에서의 확인을 기다림. 리뷰 3절)
- 선행 phase: [37](37-spotify-device-on-book-click.md) (머지됨. 같은 리더 음악 코드를 고친다)
- 관련 이슈: #85
- 브랜치: `feat/85-reactions`
- 계획 커밋: `dffd0eb`
- 구현 커밋: `35ea1f0` (RED `c6aa034`)
- 리뷰 문서: [38-reactions-review.md](../reviews/38-reactions-review.md) (리뷰 단계에서 작성)

## 목표

리더에서 재생 중인 곡에 좋아요·싫어요를 누를 수 있고, 후보의 재생 시작·끝과 함께 BE에 반응으로 기록된다. 내부 테스트에서 "이 구간은 어울린다/별로다"를 바로 남길 수 있다.

## 배경

- 2026-12-12 개발팀 회의: Epic 7은 반응 기록. "테스트하면서 어울리지 않는 구간과 어울리는 구간을 싫어요와 좋아요로 남길 수 있어야 한다."
- BE PR #31(머지, `ef04fa5`)이 계약을 정했다. BE `docs/API.md` 4.7절(재생 규칙 5·6·8번, `track.liked`·`track.disliked`), 4.8절(반응 기록), D-74, D-75, ADR-077.
  - 반응 여섯 가지: `started`, `completed`, `liked`, `unliked`, `disliked`, `undisliked`. `position_ms`는 곡 전체에서의 위치.
  - 좋아요는 곡 단위(우리 곡 `track.id`, 지정 곡 `spotify_track_id`), 싫어요는 우리 곡은 구간, 지정 곡은 Spotify 곡 단위.
  - 싫어요는 기록만 한다(D-75). 싫어요한 후보도 다시 나오며 그때 `track.disliked`가 `true`다. 싫어요 뒤에 미리 받은 응답을 버리는 규칙은 없다.
  - 일시정지·다시 재생은 보내지 않는다.
- 사용자 결정(2026-12-14): 하단 막대를 늘 두 줄로 두고 아랫줄에 재생·좋아요·싫어요를 둔다. 싫어요 취소는 "되돌리기"와 토글을 함께 둔다. 취소해도 지금 곡은 그대로 둔다.

## 범위

### 하는 것

- **반응 API**: `POST /api/recommendations/{id}/events` 호출 함수. 실패해도 재생과 화면에 영향을 주지 않는다(보내고 잊는다).
- **응답 타입**: `CandidateTrack`에 `disliked: boolean`을 더한다. 목 응답에도 넣는다.
- **재생 시작(`started`)**: 후보가 처음 소리를 낼 때 한 번 보낸다.
  - 우리 음원: 지금 구간의 요소가 처음 `playing`을 낼 때. 일시정지 뒤 다시 재생은 보내지 않는다.
  - 지정 곡: 재생 요청이 성공(`playing`)했을 때.
  - 지정 곡 이어 재생(재생 규칙 2번, D-73): 같은 곡을 새 후보로 바꿀 때 새 후보 ID로 그때의 위치를 담아 보낸다.
- **재생 끝(`completed`)**: 우리 음원은 구간 끝에 닿았을 때, 지정 곡은 곡이 끝났을 때.
- **좋아요**: 아랫줄의 따봉 토글. 누르면 `liked`/`unliked`를 보내고, 들고 있는 후보 가운데 같은 곡의 표시를 바꾼다(재생 규칙 8번).
- **싫어요**: 아랫줄의 싫어요 버튼.
  - 지금 후보가 싫어요 안 된 상태면 `disliked`를 보내고 음악을 멈추지 않고 다음 후보로 넘어간다(재생 규칙 5번). 넘어가는 규칙은 재생할 수 없을 때(`segmentFailed`)와 같다. 남은 후보가 없으면 곡 없음(6번)이고, 미리 받은 응답은 지금처럼 보낸 ID가 달라져 쓰지 않는다.
  - 지금 후보가 이미 싫어요한 상태면(BE의 `disliked: true`로 다시 나옴) 버튼이 눌린 채로 보이고, 누르면 `undisliked`를 보낸다. 곡은 그대로 둔다.
  - 싫어요 직후 "싫어요 되돌리기" 버튼이 다음 쪽 넘김(도착) 전까지 보인다. 누르면 싫어요한 후보 ID로 `undisliked`를 보내고 사라진다. 지금 곡은 그대로 둔다.
- **사용자 표시 덮어쓰기**: 좋아요·싫어요를 누른 뒤 받는(또는 미리 받아 둔) 응답에도 사용자가 마지막으로 누른 상태를 입힌다. 미리 받은 응답이 누르기 전에 만들어졌을 수 있기 때문이다.
- **하단 막대 두 줄**: 윗줄은 이전 쪽·쪽수(마지막 쪽 안내 포함)·다음 쪽, 아랫줄은 곡 줄·Spotify 로고를 왼쪽에, (되돌리기·)재생·좋아요·싫어요를 오른쪽 끝에 둔다. 곡이 없어도 아랫줄 높이는 늘 같다(본문 쪽 나눔이 흔들리지 않게).

### 하지 않는 것

- 싫어요한 후보를 FE가 고르지 않는 것(D-75: 재생 규칙은 그대로, 표시만).
- 되돌린 뒤 싫어요한 곡으로 돌아가기.
- 반응 실패 재시도·오프라인 큐.
- 좋아요 목록 화면, 반응 기록 내보내기(Epic 9).
- Spotify와 우리 음원 사이의 순서 페이드(다음 phase로 미룬다).

## 설계

### FSD 배치

| 레이어   | 슬라이스         | 세그먼트 | 만들거나 바꿀 것                                                                                           |
| -------- | ---------------- | -------- | ---------------------------------------------------------------------------------------------------------- |
| entities | `recommendation` | api      | `sendPlaybackEvent(id, { type, position_ms })`                                                             |
| entities | `recommendation` | model    | `CandidateTrack.disliked`, `PlaybackEventType`, `PlaybackEventRequest`                                     |
| shared   | `lib/audio`      | -        | `useSegmentAudio`: `onStarted(positionMs)`(구간마다 한 번), `onEnded(positionMs)`, `position()`            |
| shared   | `lib/spotify`    | -        | `useSpotifyPlayer`: `onStarted()`, `onEnded(positionMs)`(곡 길이), `position()`(`getCurrentState`)         |
| pages    | `book-reader`    | lib      | `reactions.ts`: 같은 곡·같은 구간의 키, 사용자 표시 덮어쓰기, 싫어요 뒤 넘어가기, 버튼 상태 계산           |
| pages    | `book-reader`    | model    | `use-scene-music.ts`: 반응 보내기, `like`·`dislike`·`undoDislike`, 되돌리기 대상, D-73 이어 재생 `started` |
| pages    | `book-reader`    | ui       | `ReaderBottomBar.tsx`: 두 줄, 좋아요·싫어요·되돌리기 버튼                                                  |
| app      | `mocks`          | -        | 반응 기록 핸들러(204), 위치 응답 목에 `disliked`                                                           |

좋아요·싫어요는 리더에서만 쓰므로 `features`로 빼지 않고 `pages/book-reader` 안에 둔다(CLAUDE.md "어디에 둘지").

### API

- `POST /api/recommendations/{id}/events`, 본문 `{ "type": "...", "position_ms": 0 이상 정수 }`, `204`. `404`(없는 기록), `400`은 무시한다.
- `position_ms`: 우리 음원은 오디오 요소의 `currentTime`(곡 전체 기준, 정수로 내림). 지정 곡은 SDK `getCurrentState().position`. 위치를 알 수 없으면 0이 아니라 그 후보의 시작점(우리 음원은 `segment.start_ms`, 지정 곡은 0)을 보낸다.
- 같은 곡의 키: 좋아요는 `embedding`이면 `track:{track.id}`, `designated`면 `spotify:{spotify_track_id}`. 싫어요는 `embedding`이면 `segment:{track.id}:{start_ms}:{end_ms}`(응답에 구간 ID가 없어서 곡과 구간 위치로 가린다), `designated`면 `spotify:{id}`.

### 화면과 상태

```
[<]            3–4 / 120            [>]
[▶][♡][👎][↶] Quiet Streets · CC BY…   [Spotify]
```

- 아랫줄 버튼은 40px 아이콘 버튼(`Button variant="ghost" size="icon"`). 아이콘은 lucide `ThumbsUp`, `ThumbsDown`, `Undo2`.
- 좋아요: `aria-pressed`, 이름 "좋아요". 누른 상태는 채운 따봉(`fill-current`)와 `text-brand`.
- 싫어요: 이름은 안 누른 상태 "싫어요 (다음 곡)", 누른 상태 "싫어요 취소"이며 `aria-pressed`.
- 되돌리기: 이름 "싫어요 되돌리기". 싫어요 직후부터 다음 도착 전까지만 보인다(타이머 없이 상태로).
- 곡이 없거나 끝난 지정 곡이면 아랫줄 버튼은 그리지 않고 높이만 남긴다.
- 반응을 보내는 동안의 로딩·실패 표시는 없다. 표시는 누르는 즉시 바꾼다.
- 낭독기: 싫어요로 곡이 바뀌면 지금처럼 곡 줄 알림이 새 곡을 읽는다. 되돌리면 "싫어요를 되돌렸습니다"를 같은 알림 영역으로 읽는다.

### 새 의존성

없음.

## 테스트 계획

| 바꿀 동작                                                                                                                                                                                                                  | 테스트 파일                                       | RED에서 실패할 이유          |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- | ---------------------------- |
| 반응을 `POST /recommendations/{id}/events`로 보낸다                                                                                                                                                                        | `entities/recommendation/api/events.test.ts`      | 모듈 없음                    |
| 구간이 처음 소리를 낼 때 `onStarted(start_ms 근처)`를 한 번 부르고, 일시정지 뒤 다시 재생은 부르지 않는다. `position()`이 지금 위치를 준다. 구간 끝의 `onEnded`에 위치를 준다                                              | `shared/lib/audio/use-segment-audio.test.ts`      | 처리기·함수 없음             |
| 재생 요청이 성공하면 `onStarted`를 부른다. `position()`이 SDK 상태의 위치를 준다. 곡이 끝나면 `onEnded(곡 길이)`                                                                                                           | `shared/lib/spotify/use-spotify-player.test.ts`   | 처리기·함수 없음             |
| 같은 곡·같은 구간의 키, 덮어쓰기가 응답 후보의 `liked`·`disliked`를 바꾼다                                                                                                                                                 | `pages/book-reader/lib/reactions.test.ts`         | 모듈 없음                    |
| 싫어요 뒤 넘어가기: 지정 곡 → 다음 지정 곡 → `embedding` 무작위, `embedding` → 아직 안 튼 `embedding`, 남은 것 없으면 곡 없음                                                                                              | `pages/book-reader/lib/reactions.test.ts`         | 함수 없음                    |
| 재생 시작·끝에 `started`·`completed`를 보낸다. D-73 이어 재생에 새 후보의 `started`를 보낸다                                                                                                                               | `pages/book-reader/model/use-scene-music.test.ts` | 보내지 않음                  |
| 좋아요 토글이 `liked`/`unliked`를 보내고 같은 곡 후보의 표시를 바꾼다                                                                                                                                                      | `pages/book-reader/model/use-scene-music.test.ts` | `like` 없음                  |
| 싫어요가 `disliked`를 보내고 다음 후보로 넘어가며 되돌리기 대상을 남긴다. 되돌리기는 `undisliked`를 보내고 곡을 바꾸지 않는다. 다음 도착에서 되돌리기 대상이 사라진다. 이미 싫어요한 후보에서 누르면 `undisliked`만 보낸다 | `pages/book-reader/model/use-scene-music.test.ts` | `dislike`·`undoDislike` 없음 |
| 누르기 전에 미리 받은 응답에도 누른 상태가 입혀진다                                                                                                                                                                        | `pages/book-reader/model/use-scene-music.test.ts` | 덮어쓰기 없음                |

`ReaderBottomBar.tsx`(두 줄, 버튼)는 TDD 대상이 아니라 목 모드 브라우저에서 확인한다.

## 작업 단계

- [x] 1. RED: 위 테스트를 쓰고 실패를 확인해 테스트만 커밋한다.
- [x] 2. 반응 API·타입(`disliked`)·목 핸들러.
- [x] 3. `useSegmentAudio`·`useSpotifyPlayer`의 시작·끝·위치.
- [x] 4. `reactions.ts`(키, 덮어쓰기, 싫어요 넘어가기).
- [x] 5. `useSceneMusic`: `started`·`completed`, `like`·`dislike`·`undoDislike`, 이어 재생 `started`.
- [x] 6. 하단 막대 두 줄과 버튼.
- [x] 7. 목 모드 브라우저 확인: 우리 음원·지정 곡에서 버튼, 싫어요 뒤 다음 곡, 되돌리기, 네트워크 탭의 반응 요청과 `position_ms`, 휴대폰 폭(375px) 배치.

## 완료 기준

- [x] `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm test`가 통과한다.
- [x] 후보가 처음 소리를 낼 때 `started`가 한 번 가고, 일시정지 뒤 다시 재생은 보내지 않는다.
- [x] 구간 끝·지정 곡 끝에 `completed`가 간다.
- [x] 지정 곡 이어 재생에 새 후보 ID의 `started`가 간다.
- [x] 좋아요 토글이 `liked`/`unliked`를 보내고, 같은 곡 후보(미리 받은 응답 포함)의 표시가 바뀐다.
- [x] 싫어요가 `disliked`를 보내고 음악을 멈추지 않고 재생 규칙 5번대로 다음 후보로 넘어간다.
- [x] 싫어요 직후 되돌리기가 다음 도착 전까지 보이고, 누르면 `undisliked`를 보내며 곡은 그대로다.
- [x] `disliked: true` 후보에서는 싫어요 버튼이 눌린 상태이고 누르면 `undisliked`만 간다.
- [x] 모든 반응의 `position_ms`가 곡 전체 기준 0 이상 정수다.
- [x] 반응 요청이 실패해도 재생과 표시가 그대로다.
- [x] 하단 막대가 곡 유무와 관계없이 같은 높이의 두 줄이고, 375px 폭의 지정 곡에서도 버튼·곡 이름(잘림)·Spotify 로고가 겹치지 않는다.
- [x] 버튼은 키보드로 누를 수 있고 이름과 `aria-pressed`가 맞다.

## 위험과 열린 질문

- 하단 막대가 두 줄이 되면 한 화면의 본문이 한두 줄 줄어든다(사용자 결정).
- SDK의 곡 끝 감지는 지금 "멈춤·위치 0"으로 본다(Phase 34). 그 순간의 위치는 0이라 `completed`에는 마지막으로 받은 상태의 곡 길이(`duration`)를 보낸다.
- 싫어요 구간의 키에 구간 ID가 없어 `track.id`와 구간 위치로 가린다. 같은 곡에 위치가 같은 구간이 둘이면 같은 구간으로 본다(BE에서도 같은 구간일 것이라 문제 없다고 본다).

## 변경 기록

- 2026-12-14: 작성
- 2026-12-14: 구현 중 정한 것.
  - 사용자 표시 덮어쓰기는 응답을 고쳐 쓰지 않고, 표시를 읽을 때 누른 상태(`Marks`)를 먼저 보는 방식으로 했다. 미리 받아 둔 응답·받는 중인 응답에도 같이 적용되고 응답 객체는 BE 값 그대로 남는다.
  - 되돌리기를 누르면 그 버튼이 사라지므로 포커스를 싫어요 버튼으로 옮기고, "싫어요를 되돌렸습니다"를 알림 영역으로 읽는다.
  - 지정 곡 `started`의 위치는 처음부터 재생하므로 0, `completed`는 SDK가 마지막으로 준 곡 길이(모르면 0)로 보낸다.
- 2026-12-14: 머지 뒤 사용자 요청으로 좋아요 아이콘을 하트(`Heart`)에서 따봉(`ThumbsUp`)으로 바꾼다. 싫어요(`ThumbsDown`)와 짝을 맞춘다. 동작·이름·`aria-pressed`는 그대로다.
- 2026-12-14: 사용자 요청으로 아랫줄의 재생·좋아요·싫어요를 오른쪽 끝으로 옮긴다. 곡 줄과 Spotify 로고가 왼쪽에서 남은 폭을 채운다. 되돌리기는 재생 왼쪽에 두어, 나타나고 사라져도 재생·좋아요·싫어요의 자리가 움직이지 않게 한다.
