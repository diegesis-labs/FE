# Phase 33: 위치 알림과 음악 재생

- 상태: 리뷰 중
- 선행 phase: 없음 ([30 리더 보기 설정](30-reader-view-settings.md)의 "위치 알림 phase에 넘길 것"을 이어받는다)
- 관련 이슈: [#78](https://github.com/diegesis-labs/FE/issues/78) (BE [Epic 6 #29](https://github.com/diegesis-labs/BE/issues/29))
- 브랜치: `feat/78-position-music`
- 계획 커밋: `dd1d92f`, 계획 변경 `17ef04f`
- 구현 커밋: RED `ab70fbc` → `3a8b3c7` (recommendation), RED `028b356` → `1246df3`·`a068e3f` (읽은 위치), RED `9be082a` → `8ce1240` (audio), RED `6ff1123` → `313cd8e` (lib), RED `fdb445a` → `3abd64e` (model), `3e3115a` (목), `3387dc7` (화면), `4a42e23` (architecture), 화면 확인 수정 `d4610e8`
- 리뷰 문서: [33-position-music-review.md](../reviews/33-position-music-review.md) (리뷰 단계에서 작성)

## 목표

리더에서 쪽을 넘기면 그 화면의 장면에 맞는 우리 음원의 구간이 바로 나온다. 같은 장면을 읽는 동안에는 곡이 이어지고, 쪽 보기나 글자 크기를 바꿔도 곡은 그대로다. 책을 다시 열면 마지막으로 읽은 쪽에서 시작한다.

## 배경

- BE 계약은 [BE PR #28](https://github.com/diegesis-labs/BE/pull/28)(2026-12-09 머지)로 확정됐다: [API.md](https://github.com/diegesis-labs/BE/blob/main/docs/API.md) 4.5절(`last_position`), 4.7절(위치 알림, 읽은 위치 저장, 재생 규칙), D-73.
  - 위치 알림 `POST /api/books/{id}/position`은 **읽은 위치를 저장하지 않는다.** 그래서 다음 화면의 범위로 미리 불러도 된다.
  - 읽은 위치는 `PUT /api/books/{id}/last-position`으로 따로 저장한다. 두 요청은 순서를 맞추지 않아도 된다.
  - 응답은 요청한 순간에 재생 중인 곡(`current_recommendation_id`)에 따라 달라진다. 재생 중에 받아 둔 `keep`은 곡이 끝난 뒤에는 맞지 않으므로, 곡이 없어지면 `null`로 다시 받는다.
  - 미리 받고 넘어가지 않은 화면의 후보도 선곡 기록에 남는다. BE가 괜찮다고 했다(실제 재생은 반응 기록의 `started`로 안다, Epic 7).
- [2026-12-03 개발팀 회의](https://raewoo0908.atlassian.net/wiki/spaces/Diegesis/pages/9306123) (2026-12-10에 다시 읽음, 바뀐 결정 없음)
  - D3·D4: 쪽 보기나 글자 크기를 바꿔도 음악은 바꾸지 않고, 바뀐 쪽 표 기준으로 다음 화면을 다시 미리 받는다.
  - D5: 음악을 트는 계기는 사용자가 직접 쪽을 넘기는 행동이다.
- [2026-12-01 전체 회의](https://raewoo0908.atlassian.net/wiki/spaces/Diegesis/pages/3277330) (2026-12-10에 읽음): 구간을 처음부터 재생하고 구간이 끝나면 멈춘다. 4.7절 재생 규칙 3과 같다.
- BE 구현(`feat-6-position`)은 아직 없다. 목 API로 먼저 만들고, BE가 올라오면 실제 BE로 확인한다(위험 2).
- Spotify 연결과 지정 곡 재생은 [#79](https://github.com/diegesis-labs/FE/issues/79)(다음 phase)에서 한다. 이 phase에서는 `designated` 후보를 **재생할 수 없는 후보**로 본다. 4.7절 재생 규칙 1·2에 따라 Spotify를 연결하지 않은 사용자와 같은 동작이다.

## 범위

### 하는 것

**A. 위치 알림과 미리 받기**

Phase 30의 "위치 알림 phase에 넘길 것" 표대로 한다. 위치 알림은 아래 표의 **정한 순간에만** 보낸다. 화면의 상태가 바뀌었다고 저절로 다시 보내지 않는다.

| 순간                                                  | 음악                                | 위치 알림                                                                        |
| ----------------------------------------------------- | ----------------------------------- | -------------------------------------------------------------------------------- |
| 사용자가 다음 쪽으로 넘김 (버튼·키·탭·끌기)           | **미리 받아 둔 응답**대로 튼다 (D5) | 넘긴 뒤의 다음 화면 범위로 미리 받기                                             |
| 미리 받은 응답을 쓸 수 없는 넘김 (아래)               | 도착한 화면의 응답대로 튼다         | 도착한 화면 범위로 보내고, 이어서 다음 화면 범위로 미리 받기                     |
| 쪽 보기·글자 크기를 바꾸고 보기 설정 창을 닫음        | 그대로 (D3, D4)                     | 새 쪽 표 기준 다음 화면 범위로 다시 미리 받기                                    |
| 창 크기·회전으로 쪽 표가 바뀜                         | 그대로                              | 위와 같다 (Phase 30 열린 질문 3을 이렇게 정한다)                                 |
| 구간이 끝남, 틀 후보가 모두 실패                      | 멈춘다                              | 받아 둔 응답을 버리고 `current_recommendation_id: null`로 다시 미리 받기 (4.7절) |
| 일시정지 뒤 다시 재생을 눌렀는데 `audio_url`이 만료됨 | 새 응답대로 튼다                    | 지금 화면 범위를 `null`로 보내기 (4.7절)                                         |
| 책을 엶                                               | 지금 화면의 응답대로 튼다           | 지금 화면 범위로 보내고, 이어서 다음 화면 범위로 미리 받기                       |

1. 미리 받은 응답은 그 요청의 범위·`current_recommendation_id`와 함께 하나만 둔다. 다음 쪽으로 넘겼을 때 범위가 같고, 그 뒤 재생 상태가 바뀌지 않았고, `audio_url`이 5분 안에 만료되지 않으면 쓴다. 아직 응답이 오지 않았으면 그 응답을 기다려 쓴다.
2. 쓸 수 없는 넘김: 이전 쪽으로 넘김, 챕터 경계를 넘음(다음 챕터는 쪽 표가 없어 미리 받지 않는다, 위험 3), 목차로 챕터를 옮김, 위 1의 조건이 맞지 않음. 이때는 도착한 화면의 범위가 정해진 뒤(쪽 표를 잰 뒤) 보낸다.
3. 응답이 오기 전에 다른 화면으로 넘기면, 늦게 온 앞 응답은 적용하지 않는다.
4. 보기 설정 창이 열린 동안 쪽 보기나 글자 크기를 여러 번 바꿔도 요청은 나가지 않고, 창이 닫힐 때 한 번 나간다. 쪽 보기 버튼도 이 창 안에 있어서, 확정 순간은 창이 닫히는 순간 하나로 본다. 바꾼 것이 없으면(범위와 ID가 받아 둔 것과 같으면) 요청이 나가지 않는다.

**B. 재생 규칙 (BE API.md 4.7절)**

4. `play`를 받으면 지금 곡을 멈추고 후보 가운데 하나를 튼다. `designated`는 건너뛰고(이 phase), `embedding` 후보 가운데 하나를 무작위로 고른다. `candidates`가 비었거나 틀 수 있는 후보가 없으면 곡을 틀지 않는다(규칙 6·7).
5. `keep`이면 지금 곡을 그대로 둔다. 곡이 없으면 아무것도 틀지 않는다.
6. 구간은 `segment.start_ms`부터 재생하고 `segment.end_ms`에서 멈춘다. 구간이 끝나도 다음 후보를 잇지 않는다(규칙 3). 멈춘 뒤에는 `current_recommendation_id`를 `null`로 보낸다. 같은 장면에서 쪽을 넘기면 새 후보 목록을 받아 다시 곡이 나온다.
7. 음원을 불러오지 못하면(주소 만료, 네트워크) 그 후보를 재생할 수 없는 것으로 보고 아직 틀지 않은 `embedding` 후보로 넘어간다. 모두 실패하면 곡을 틀지 않는다.
8. 사용자가 일시정지하면 곡은 "재생 중"으로 본다(같은 `recommendation_id`를 계속 보낸다). 다시 재생을 누를 때 `audio_url_expires_at`이 지났으면 4.7절대로 지금 화면을 `current_recommendation_id: null`로 다시 알려 새 후보를 받아 튼다.
9. 곡과 곡 사이는 앞 곡을 멈춘 뒤 다음 곡을 시작한다. 우리 음원끼리의 크로스페이드는 이 phase에서 하지 않는다(4.7절은 허용).
10. 리더를 떠나면(책 목록으로, 뒤로 가기) 곡을 멈춘다.

**C. 읽은 위치**

11. 화면을 바꿀 때마다 그 화면의 기준 문장(URL의 `s`, 화면의 첫 문장)을 `PUT /api/books/{id}/last-position`으로 저장한다. 같은 책의 저장 요청은 차례대로 보내서 늦게 보낸 값이 먼저 보낸 값에 덮이지 않게 한다.
12. 저장하면 책 정보 캐시의 `last_position`도 바꾼다. 책 목록으로 나갔다가 다시 열 때 캐시에 남은 옛 위치로 열리지 않게 하기 위해서다.
13. 저장에 실패해도 읽기를 막지 않고 알리지 않는다(다음 넘김 때 다시 저장된다).

**D. 하단 막대의 곡 한 줄**

14. 곡이 재생 중이거나 일시정지일 때 하단 막대 가운데(쪽수 아래)에 한 줄을 보인다: 재생/일시정지 버튼, 그리고 `attribution`(제목·아티스트·라이선스가 들어 있는 저작자 표기, 4.7절 "재생 중인 곡의 정보와 함께 `attribution`을 보여 줍니다"). 좁은 화면에서는 말줄임하고 전체 문구는 `title`과 낭독기용 이름으로 준다.
15. 브라우저가 자동 재생을 막으면 같은 자리에 `음악 켜기` 버튼을 보인다. 누르면 그 자리에서 재생한다.
16. 곡이 바뀌면 낭독기에 "지금 음악: 제목, 아티스트"를 한 번 읽어 준다(`aria-live="polite"`, 쪽 알림과 겹치지 않게 따로 둔다).

**E. 목 API**

17. `POST /api/books/{id}/position`, `PUT /api/books/{id}/last-position`을 4.7절 형식대로 흉내 낸다. 장면은 관리자 조회와 같은 `scenesOf`를 쓰고, 장면 고르기 우선순위(언급된 곡이 있는 장면 → 문장을 가장 많이 차지한 장면 → 먼저 나온 장면), `keep`/`play` 판단, 검증(400, 404)을 BE와 같게 한다.
    - `embedding` 후보는 목 곡(`tracks.ts`)의 구간 3개를 장면마다 정해진 방식으로 고르고, `audio_url`은 `/mock-audio/<파일>`(구간마다 음 높이가 다른 WAV)이다.
    - 언급된 곡이 있는 장면(장면 2)은 `designated` 후보 2개를 맨 앞에 둔다. 이 phase에서는 건너뛰는지 확인하는 데 쓴다.
    - 선곡 기록(`recommendation_id` → 장면)은 메모리에 두고, 읽은 위치는 `localStorage`(`diegesis-mock-last-position`)에 둬서 새로고침 뒤에도 남는다. 새 키는 목을 끈 빌드의 정리 목록(`enable-mocking.ts`)에 더한다.
    - 시나리오: `position-error`(위치 알림만 500), `position-empty`(언제나 빈 `candidates`).
18. `docs/architecture.md` 3장 "목 API"에 위 내용을 적는다.

### 하지 않는 것

- Spotify 연결, 지정 곡 재생, D-73(끝난 지정 곡의 ID를 계속 보내기), 같은 지정 곡 이어 재생, Spotify 출처 표시, CSP 변경 ([#79](https://github.com/diegesis-labs/FE/issues/79), 다음 phase).
- 좋아요·싫어요와 반응 기록 (Epic 7, 4.8절). 그래서 재생 규칙 5(싫어요로 넘기기)도 하지 않는다.
- 크로스페이드, 음량 조절, 곡 안에서 위치 옮기기.
- 다음 챕터 첫 화면의 미리 받기 (위험 3).
- 위치 알림 묶어 보내기(빠르게 넘길 때). 넘길 때마다 미리 받기 한 번이 나가고, 늦게 온 앞 응답은 버린다(A-3). BE API.md 5절의 묶기 합의는 실제 BE에서 잰 뒤에 정한다.
- 관리자 챕터 조회의 `mentioned_tracks[].spotify_track_id` 표시 (다음 phase에서 지정 곡과 함께).

## 설계

### FSD 배치

음악 재생은 지금 리더에서만 쓰므로 판단과 상태는 `pages/book-reader`에 둔다 (CLAUDE.md "어디에 둘지 헷갈릴 때" 5번). 위치 알림의 타입과 요청은 데이터 개념이라 `entities`에, 오디오 요소를 다루는 일은 비즈니스와 무관한 브라우저 구독이라 `shared/lib`에 둔다.

| 레이어   | 슬라이스         | 세그먼트 | 만들거나 바꿀 것                                                                                                                                                                                                                                  |
| -------- | ---------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| shared   | (lib)            | audio    | `use-segment-audio.ts`: 오디오 요소 하나를 만들어 두고, 원하는 상태(주소, 시작·끝 위치, 재생 여부)에 맞춘다. 끝 도달·실패·자동 재생 막힘을 알린다                                                                                                 |
| entities | `recommendation` | model    | `types.ts`: 위치 알림 요청·응답, 후보, `track`의 타입 (4.7절 형식 그대로, snake_case)                                                                                                                                                             |
| entities | `recommendation` | api      | `position.ts`: 위치 알림 요청 함수 `notifyPosition`(`apiClient`), 응답을 쓸 수 있는지(주소 만료) 판단                                                                                                                                             |
| entities | `book`           | api      | `last-position.ts`: 읽은 위치 저장 mutation(같은 책은 차례대로), 책 정보 캐시의 `last_position` 고치기                                                                                                                                            |
| pages    | `book-reader`    | lib      | `paginate.ts`: 다음 화면의 범위 `nextViewRange`. `scene-music.ts`(새): 재생 상태와 규칙(응답 적용, 후보 고르기, 지금 보낼 ID, 미리 받은 응답을 쓸지)                                                                                              |
| pages    | `book-reader`    | model    | `use-scene-music.ts`(새): A의 순간마다 위치 알림 보내기, 미리 받은 응답 보관, 재생 상태, 오디오 연결. `use-reader.ts`: 넘김·챕터 이동·쪽 표 측정·설정 창 닫힘에서 부르기, 읽은 위치 저장. `use-pagination.ts`: 쪽 표를 잰 순간 알림(`onMeasured`) |
| pages    | `book-reader`    | ui       | `ReaderBottomBar.tsx`: 곡 한 줄, 재생/일시정지, 음악 켜기                                                                                                                                                                                         |
| app      | (mocks)          | -        | `handlers.ts`, `position.ts`(새): 위치 알림·읽은 위치 목, `enable-mocking.ts` 정리 키                                                                                                                                                             |

`entities/recommendation`은 이름 그대로 "선곡 기록(후보)"이다. Epic 7의 반응 기록(`POST /api/recommendations/{id}/events`)도 여기에 들어간다.

### 위치 알림은 정한 순간에 보내는 요청이다

위치 알림은 TanStack Query의 쿼리로 다루지 않는다. 부를 때마다 BE에 선곡 기록이 남는 명령이고, 보낼 순간은 사용자 동작(A의 표)이 정한다. 쿼리 키로 다루면 재생 상태나 범위가 바뀔 때마다 저절로 다시 나가서, 회의에서 정한 순간과 다른 때 요청이 나간다.

- `entities/recommendation/api/position.ts`의 `notifyPosition(bookId, body)`이 `apiClient`로 `POST`하고 응답을 돌려준다. 캐시하지 않는다.
- `use-scene-music`이 A의 순간마다 이 함수를 부른다. 부르는 곳은 이벤트다: 넘김·챕터 이동 처리기(`use-reader`의 `turn`, `goToChapter`), 쪽 표를 잰 순간(`use-pagination`의 ref 콜백, 이미 Effect가 아니라 이것으로 잰다), 오디오의 끝·오류 콜백, 재생 버튼. `useEffect`와 타이머는 쓰지 않는다(CLAUDE.md 코드 규칙).
- 요청마다 번호를 매겨, 응답이 왔을 때 더 새 요청이 있으면 버린다(A-3). 미리 받은 응답은 `{ 범위, current_recommendation_id, 응답 }` 하나만 두고, 새로 미리 받으면 바꾼다.
- 넘길 때 미리 받은 응답을 쓸지는 `scene-music.ts`의 순수 함수가 정한다(A-1: 범위가 같은지, 보낸 ID가 지금 보낼 ID와 같은지, 주소가 5분 안에 만료되지 않는지).
- 쪽 표를 잰 순간: `use-pagination`이 새 쪽 표를 재면 `onMeasured`로 알린다(쪽 표의 조건이 바뀔 때만 잰다). `use-reader`가 그 쪽 표에서 지금 화면과 다음 화면의 범위를 계산해 `use-scene-music`에 넘긴다.
  - 챕터가 바뀌었으면(책을 엶, 챕터 경계를 넘음, 목차, 뒤로 가기) **도착**으로 보고 지금 화면으로 보낸다.
  - 같은 챕터면(쪽 보기, 글자 크기, 창 크기, 글꼴) 다음 화면만 다시 미리 받는다. 보기 설정 창이 열려 있으면 보내지 않고 창이 닫힐 때 보낸다. 도착 응답을 기다리는 중이면 보내지 않는다(도착을 적용한 뒤 그때의 다음 화면을 미리 받는다).
- 미리 받기는 같은 범위·같은 ID로 이미 받았거나 받는 중이면 다시 보내지 않는다.
- Phase 30의 `settingsCommit`은 쓰지 않는다. 쪽 보기 버튼도 보기 설정 창 안에 있어서 "창이 닫힘"이 확정 순간과 같고, 창 크기 변경도 같은 길(쪽 표를 잰 순간)로 다룰 수 있다.
- 실패하면 다시 시도하지 않고 곡 없이 읽기를 계속한다(알림 없음, 개발자 도구에만 보임). 다음 넘김에서 다시 보낸다.
- 읽은 위치 저장(`PUT`)은 캐시를 고쳐야 하고 같은 책의 저장을 차례대로 보내야 해서 TanStack Query의 mutation을 쓴다(아래 "읽은 위치").

### 재생 상태 (`lib/scene-music.ts`)

순수 함수로 만들어 테스트한다. 무작위는 인자로 받는다.

| 상태      | 뜻                                                | 보내는 `current_recommendation_id` |
| --------- | ------------------------------------------------- | ---------------------------------- |
| `idle`    | 곡 없음(처음, 구간 끝, 틀 후보 없음, 모두 실패)   | `null`                             |
| `playing` | 후보 하나를 재생 중                               | 그 후보의 ID                       |
| `paused`  | 사용자가 일시정지                                 | 그 후보의 ID                       |
| `blocked` | 브라우저가 자동 재생을 막음(`음악 켜기`를 기다림) | 그 후보의 ID                       |

- 응답 적용: `keep` → 그대로. `play` → 그 목록을 기억하고 `embedding` 가운데 무작위 하나를 `playing`으로. 틀 후보가 없으면 `idle`.
- 구간 끝 → `idle`. 음원 실패 → 같은 목록에서 아직 틀지 않은 `embedding` 하나, 없으면 `idle`.
- 다음 phase가 `designated`와 D-73(끝난 지정 곡은 `idle`이 아니라 ID를 계속 보냄)을 여기에 더한다.

### 오디오 (`shared/lib/audio/use-segment-audio.ts`)

- 오디오 요소는 리더가 열려 있는 동안 하나만 쓴다(`new Audio()`, DOM에 붙이지 않음). 곡마다 새로 만들지 않는 이유: Safari는 사용자 조작으로 한 번 재생한 요소만 뒤이어 재생을 허락한다.
- 원하는 상태 `{ src, startMs, endMs, playing }`를 받아 맞춘다. 주소가 바뀌면 `startMs`로 옮긴 뒤 재생하고, `timeupdate`에서 `endMs`에 닿으면 멈추고 끝을 알린다(`onEnded`). 오류는 `onError`, `play()`가 `NotAllowedError`로 거절되면 `onBlocked`.
- 리더를 떠나면 멈추고 주소를 비운다.
- 관리자 화면의 구간 듣기(`pages/admin-track-version/model/segment-playback.ts`)는 사용자가 위치를 옮기는 경우까지 다뤄 이 훅과 다르다. 옮기지 않는다.

### 자동 재생

- 크롬은 사용자가 그 페이지와 한 번 상호작용했으면 소리 있는 재생을 허락한다. 책 카드를 눌러 들어오므로 보통은 막히지 않는다. 새 탭에 리더 주소를 바로 열면 막힐 수 있다.
- Safari(특히 iOS)는 더 엄격하다. 쪽 넘김 처리기 안에서 오디오 요소를 "깨워 두고"(같은 요소에 대해 조작 중에 `play()`를 한 번 부름), 응답이 늦게 와도 그 요소로 재생한다. 그래도 막히면 `blocked`가 되어 `음악 켜기`를 보인다.
- 실제 기기 확인은 리뷰 항목으로 둔다(위험 1).

### 읽은 위치

- `use-reader`의 `turn`, `goToChapter`가 URL의 `s`를 바꿀 때, 같은 값을 저장 mutation에 넘긴다. 이 값이 지금 리더가 쓰는 기준 문장이라 다시 열 때 `resolvePosition`이 같은 쪽을 연다. 챕터 경계에서 이전 챕터로 갈 때의 기준 문장은 그 챕터의 마지막 문장이고, 이 값으로 열면 마지막 쪽이 열린다(`pageForAnchor`, 마지막 문장이 시작하는 쪽).
- 같은 책의 저장은 mutation `scope`(`last-position:<bookId>`)로 차례대로 보낸다.
- 쪽 보기·글자 크기를 바꿔도 기준 문장은 그대로라 저장하지 않는다.

### API

| 엔드포인트                          | 언제               | 요청                                                                                 | 쓰는 응답                                                                   |
| ----------------------------------- | ------------------ | ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| `POST /api/books/{id}/position`     | A의 표에 적은 순간 | `chapter_no`, `first_sentence_idx`, `last_sentence_idx`, `current_recommendation_id` | `action`, `candidates[]` (`recommendation_id`, `selection_reason`, `track`) |
| `PUT /api/books/{id}/last-position` | 화면을 바꿀 때     | `chapter_no`, `first_sentence_idx`                                                   | `204`                                                                       |

- 범위는 지금 리더의 `visibleRange`(쪽에 조금이라도 걸친 첫 문장과 마지막 문장)다. 두 쪽 보기면 두 쪽을 합친 범위다.
- `track`의 `id`, `duration_ms`, `segment`, `license`, `attribution`, `audio_url*`은 `designated`면 `null`이다. 타입을 그대로 nullable로 두고, `embedding`이면 있다고 보는 좁히기 함수를 둔다.
- 4.7절의 `400`, `404`는 FE가 범위를 챕터 안에서만 만들므로 생기지 않는다. 생기면 다른 실패처럼 곡 없이 계속한다.

### 화면과 상태

| 상태                      | 하단 막대 가운데                                       |
| ------------------------- | ------------------------------------------------------ |
| 곡 없음(`idle`), 요청 중  | 지금과 같다(쪽수만). 기다리는 표시는 두지 않는다       |
| 재생 중                   | 쪽수 아래 한 줄: `일시정지` 버튼 + 저작자 표기(말줄임) |
| 일시정지                  | 같은 줄: `재생` 버튼 + 저작자 표기                     |
| 자동 재생 막힘(`blocked`) | 같은 줄: `음악 켜기` 버튼                              |
| 위치 알림 실패            | 곡 없음과 같다                                         |

- 버튼은 아이콘(`Play`, `Pause`)에 `aria-label`. 마지막 쪽 안내("마지막 쪽입니다 · 책 목록으로")와 곡 줄이 함께 나오면 곡 줄이 아래.
- 하단 막대 높이(`min-h-14`)가 두 줄을 담지 못하면 곡이 있을 때만 높이를 늘린다. 본문 쪽 높이가 바뀌어 쪽이 다시 나뉘지 않도록, **곡 줄의 자리는 늘 비워 두고**(높이 고정) 내용만 바꾼다. 리뷰에서 화면으로 확인한다.
- 색은 의미 토큰(`text-muted-foreground` 등)만, 문구는 한국어.

### 새 의존성

없음. 오디오는 브라우저 기본 `HTMLAudioElement`, 아이콘은 이미 있는 `lucide-react`.

## 테스트 계획

| 바꿀 동작                                                                                                                      | 테스트 파일                                       | RED에서 실패할 이유  |
| ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------- | -------------------- |
| 다음 화면의 범위: 한 쪽·두 쪽, 챕터 마지막 화면이면 `null`, 마지막 펼침에 쪽이 하나뿐인 경우                                   | `pages/book-reader/lib/paginate.test.ts`          | `nextViewRange` 없음 |
| `play` 적용: `designated` 건너뛰고 `embedding` 중 무작위 하나, 빈 목록·`embedding` 없음이면 `idle`                             | `pages/book-reader/lib/scene-music.test.ts`       | 파일·함수 없음       |
| `keep` 적용: 상태 그대로(재생 중이면 계속, `idle`이면 그대로)                                                                  | `pages/book-reader/lib/scene-music.test.ts`       | 함수 없음            |
| 구간 끝 → `idle`, 음원 실패 → 아직 틀지 않은 다른 `embedding`, 모두 실패 → `idle`                                              | `pages/book-reader/lib/scene-music.test.ts`       | 함수 없음            |
| 보낼 ID: `idle`이면 `null`, `playing`·`paused`·`blocked`면 그 후보의 ID                                                        | `pages/book-reader/lib/scene-music.test.ts`       | 함수 없음            |
| 미리 받은 응답을 쓸지: 범위가 같고 보낸 ID가 지금 보낼 ID와 같을 때만, 주소가 5분 안에 만료되면 못 씀, `keep`은 주소 검사 없음 | `pages/book-reader/lib/scene-music.test.ts`       | 함수 없음            |
| 위치 알림 요청 본문과 경로, 응답을 그대로 돌려줌                                                                               | `entities/recommendation/api/position.test.ts`    | 파일 없음            |
| 읽은 위치 저장: `PUT` 본문, 성공하면 책 정보 캐시의 `last_position`이 바뀜                                                     | `entities/book/api/last-position.test.ts`         | 파일 없음            |
| 오디오: 주소를 주면 `startMs`부터 재생, `endMs`에 닿으면 멈추고 `onEnded`, `play()` 거절이면 `onBlocked`, 오류면 `onError`     | `shared/lib/audio/use-segment-audio.test.ts`      | 파일 없음            |
| 리더: 책을 열면 지금 화면으로 보내 응답대로 재생 상태를 두고, 이어서 다음 화면을 미리 받는다                                   | `pages/book-reader/model/use-scene-music.test.ts` | 훅 없음              |
| 리더: 다음 쪽으로 넘기면 미리 받은 응답을 적용하고, 넘긴 뒤의 다음 화면을 미리 받는다(도착 화면 요청은 나가지 않음)            | `pages/book-reader/model/use-scene-music.test.ts` | 훅 없음              |
| 리더: 이전 쪽으로 넘기거나 미리 받은 응답을 쓸 수 없으면 도착한 화면으로 보낸다                                                | `pages/book-reader/model/use-scene-music.test.ts` | 훅 없음              |
| 리더: 재생 상태나 화면이 바뀌어도 A의 순간이 아니면 요청이 나가지 않는다                                                       | `pages/book-reader/model/use-scene-music.test.ts` | 훅 없음              |
| 리더: 보기 설정 창이 열린 동안 쪽 표를 다시 재도 보내지 않고, 닫으면 새 쪽 표 기준 다음 화면을 한 번 미리 받는다. 곡은 그대로  | `pages/book-reader/model/use-scene-music.test.ts` | 훅 없음              |
| 리더: 창이 닫힌 채 같은 챕터의 쪽 표를 다시 재면(창 크기) 다음 화면을 다시 미리 받고, 범위가 같으면 보내지 않는다              | `pages/book-reader/model/use-scene-music.test.ts` | 훅 없음              |
| 리더: 일시정지한 곡의 주소가 만료된 뒤 다시 재생하면 지금 화면을 `null`로 보낸다. 자동 재생이 막히면 음악 켜기로 바로 재생한다 | `pages/book-reader/model/use-scene-music.test.ts` | 훅 없음              |
| 리더: 구간이 끝나면 받아 둔 응답을 버리고 다음 화면을 `null`로 다시 미리 받는다                                                | `pages/book-reader/model/use-scene-music.test.ts` | 훅 없음              |
| 리더: 넘긴 뒤 응답이 오기 전에 또 넘기면 앞 응답은 적용하지 않는다                                                             | `pages/book-reader/model/use-scene-music.test.ts` | 훅 없음              |
| 리더: 쪽을 넘기거나 목차로 챕터를 옮기면 새 기준 문장으로 읽은 위치를 저장한다                                                 | `pages/book-reader/model/use-reader.test.ts`      | 저장을 부르지 않음   |
| 리더: 챕터 안에서 넘기면 도착 화면과 그 다음 화면으로 음악에 알린다. 챕터를 넘으면 알리지 않는다(쪽 표를 잰 뒤 측정이 맡는다)  | `pages/book-reader/model/use-reader.test.ts`      | 알리지 않음          |
| 리더: 쪽 표를 재면 그 표에서 지금 화면과 다음 화면을 계산해 음악에 알리고, 보기 설정 창을 닫으면 알린다                        | `pages/book-reader/model/use-reader.test.ts`      | 알리지 않음          |
| 쪽 표를 새로 재면 `onMeasured`에 그 표를 넘기고, 같은 조건이면 다시 재지 않는다                                                | `pages/book-reader/model/use-pagination.test.ts`  | 인자 없음            |

- BE 응답은 `vi.stubGlobal('fetch', …)`로 만든다. 오디오는 jsdom에 재생이 없어서 `HTMLMediaElement`의 `play`·`pause`와 `currentTime`을 테스트에서 대역으로 둔다.
- `use-scene-music` 테스트는 쪽 표를 직접 만들어 넘긴다(Phase 29의 `use-reader.test.ts`처럼 무대 크기·쪽 표를 대역으로).
- 화면(`ReaderBottomBar.tsx`)과 목(`app/mocks`)은 TDD 대상이 아니라 리뷰에서 직접 확인한다.

## 작업 단계

- [x] 1. `entities/recommendation` 타입, `api/position` 테스트 → RED 커밋 → 구현
- [x] 2. `entities/book/api/last-position` 테스트 → RED 커밋 → 구현
- [x] 3. `shared/lib/audio/use-segment-audio` 테스트 → RED 커밋 → 구현
- [x] 4. `lib/paginate`의 `nextViewRange`, `lib/scene-music` 테스트 → RED 커밋 → 구현
- [x] 5. `model/use-scene-music`, `use-reader`의 읽은 위치 저장 테스트 → RED 커밋 → 구현
- [x] 6. 목 API(`position.ts`, 핸들러, 시나리오, 정리 키)
- [x] 7. `ReaderBottomBar`에 곡 한 줄, 재생/일시정지, 음악 켜기, 낭독기 알림
- [x] 8. `docs/architecture.md` 목 API 절, BE와 합의할 것 체크
- [x] 9. 화면 확인(목): 넘기면 곡이 나옴, 같은 장면은 이어짐, 구간 끝에서 멈춤, 다음 넘김에 다시 나옴, 보기 설정 바꿔도 곡 그대로, 장면 2에서 지정 곡 건너뜀, 새로고침·다시 열기에 읽은 위치 유지
- [x] 10. `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm test`

## 완료 기준

- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm test`가 통과한다.
- [ ] (목) 책을 열고 장면이 있는 화면에서 쪽을 넘기면 구간이 `start_ms`에서 시작하고 `end_ms`에서 멈춘다. 다음 후보를 잇지 않는다.
- [ ] (목) 같은 장면 안에서 쪽을 넘기면 곡이 끊기지 않고 이어지고, 다른 장면으로 넘어가면 그 장면의 곡으로 바뀐다.
- [ ] (목) 다음 쪽으로 넘기면 미리 받아 둔 응답으로 곡이 나오고, 네트워크에는 넘긴 뒤의 다음 화면 미리 받기 한 건만 보인다. 이전 쪽·챕터 경계·목차 이동에서만 도착한 화면 요청이 나간다. 넘기지 않고 보는 동안에는 요청이 나가지 않는다.
- [ ] (목) 구간이 끝난 뒤 같은 장면에서 쪽을 넘기면 다시 곡이 나온다.
- [ ] (목) 보기 설정 창에서 글자 크기를 여러 번 바꾸는 동안 위치 알림이 나가지 않고, 창을 닫으면 다음 화면 요청이 한 번 나간다. 곡은 끊기지 않는다.
- [ ] (목) 장면 2(`designated` 후보가 있는 장면)에서 `embedding` 후보가 재생된다.
- [ ] (목) `position-error`, `position-empty`에서 곡 없이 읽을 수 있고 화면에 오류가 보이지 않는다.
- [ ] (목) 쪽을 넘긴 뒤 책 목록으로 나갔다가 다시 열거나 새로고침하면 마지막으로 본 화면이 열린다. 리더를 떠나면 곡이 멈춘다.
- [ ] 하단 막대에 재생 중인 곡의 저작자 표기와 재생/일시정지가 보이고, 일시정지·재생이 동작한다. 곡이 생기거나 없어질 때 본문 쪽 높이가 바뀌지 않는다.
- [ ] 곡이 바뀌면 낭독기가 곡 이름을 한 번 읽는다. 버튼을 키보드로 쓸 수 있다.
- [ ] 크롬과 Safari(macOS)에서 쪽 넘김으로 곡이 나온다. 자동 재생이 막힌 경우 `음악 켜기`로 재생된다. (iOS Safari는 위험 1)
- [ ] 색은 의미 토큰만, 문구는 한국어다.

## 위험과 열린 질문

1. **자동 재생.** 응답이 비동기로 오므로 브라우저가 사용자 조작 없는 재생으로 보고 막을 수 있다. 오디오 요소 하나를 쪽 넘김 중에 깨워 두는 방식으로 대응하고, 막히면 `음악 켜기`로 받는다. iOS Safari는 실제 기기에서 확인하고, 안 되면 리뷰에서 발견 사항으로 남긴 뒤 방법을 다시 정한다.
2. **BE 구현 전.** 목은 4.7절을 흉내 낸 것이라 실제 BE의 장면 고르기·응답 시간과 다를 수 있다. BE `feat-6-position`이 올라오면 로컬 BE로 완료 기준의 (목) 항목을 다시 확인하고, 이 phase의 리뷰 문서에 절을 더한다. 그 전에 머지하면 리뷰 문서에 "실제 BE 확인 못 함"으로 남긴다.
3. **챕터 경계.** 다음 챕터 첫 화면의 범위는 그 챕터의 쪽 표를 재야 알 수 있어서 미리 받지 않는다. 챕터를 넘길 때마다 한 번은 응답을 기다린다. 실제 BE의 응답 시간(BE TC-6.9.6)을 보고, 길면 다음 챕터를 미리 재는 방법을 따로 정한다.
4. **창 크기 변경.** 창을 끄는 동안 쪽 표를 여러 번 재면 다음 화면 요청도 여러 번 나갈 수 있다. 드문 일이라 그대로 두고, 리뷰에서 요청 수를 본다. 많으면 `shared/lib`에 값 늦추기 훅을 더한다.
5. **선곡 기록.** 미리 받기 때문에 사용자가 넘어가지 않은 화면의 후보도 기록된다. BE가 받아들였다(PR #28).

## 변경 기록

- 2026-12-10: 작성
- 2026-12-10: 사용자 검토 반영 — 위치 알림을 TanStack Query 쿼리(키가 바뀌면 저절로 다시 받기)로 다루던 설계를 버리고, Phase 30에 넘긴 표대로 정한 순간(넘김, 설정 확정, 구간 끝 등)에만 보내는 요청으로 바꿈. 상태 `승인됨`
- 2026-12-11: 계획 변경 — 5단계 설계 중. 쪽 보기 버튼도 보기 설정 창 안에 있어서 설정 확정 순간을 `settingsCommit` 대신 "창이 닫힘"으로 잡는다. 챕터가 바뀐 화면(책 열기, 챕터 경계, 목차, 뒤로 가기)과 창 크기 변경은 `use-pagination`이 쪽 표를 잰 순간(`onMeasured`)으로 받는다. 테스트 계획에 `use-pagination`, `use-reader`의 음악 연결, 주소 만료·음악 켜기를 더함
- 2026-12-11: 진행 — 작업 단계 1–10 끝. 2단계 순서 테스트는 타이머 대신 mutation 상태로 고침(`a068e3f`). 9단계 화면 확인(Brave, 목)에서 `음악 켜기`를 누르면 버튼이 바뀌며 포커스가 `body`로 떨어져서, 막힘·재생·일시정지를 버튼 하나로 두게 고침(`d4610e8`). Safari·iOS·실제 BE는 리뷰에서 다룬다. 상태 `리뷰 중`
