# Phase 36: Spotify 재생 요청이 "기기 없음"(404)이면 잠시 뒤 한 번 더 보내기

- 상태: 리뷰 중
- 선행 phase: [34 Spotify 연결과 지정 곡 재생](34-spotify-playback.md) (PR [#81](https://github.com/diegesis-labs/FE/pull/81) 머지). 같은 파일 `spotify-play`·`use-spotify-player`를 고친다.
- 관련 이슈: [#79](https://github.com/diegesis-labs/FE/issues/79)
- 브랜치: `fix/79-spotify-device-retry`
- 계획 커밋: `859f6f0`
- 구현 커밋: `6fcee6c` (RED `5cbfc24`), 리뷰 반영 `5058096` (RED `be47b9f`)
- 리뷰 문서: [36-spotify-device-retry-review.md](../reviews/36-spotify-device-retry-review.md) (리뷰 단계에서 작성)

## 목표

운영에서 지정 곡 재생 요청(`PUT /v1/me/player/play`)이 `404 Device not found`로 실패해 Spotify 곡이 나오지 않는다. 404를 받으면 1초 뒤 같은 요청을 한 번 더 보내서, 재생 기기가 Spotify 서버에 늦게 등록되는 경우에도 곡이 나오게 한다.

## 배경

- 2026-12-12 운영 확인(Brave, Widevine 켜짐): 재생 요청의 응답이 `{"error":{"status":404,"message":"Device not found"}}`였다. 같은 날 개발팀 회의록(Confluence "개발팀 회의 261212(토)")에도 같은 404로 Spotify 곡이 재생되지 않는다고 적혀 있다.
- 지금은 SDK의 `ready` 이벤트로 기기 ID를 받자마자 재생 요청을 보낸다(`use-spotify-player`). SDK가 기기 ID를 준 순간과 Spotify 서버가 그 기기를 아는 순간 사이에 틈이 있어, 그 사이에 보낸 요청이 "기기 없음"으로 거절되는 것으로 본다. 이 원인은 직접 재현해 확인하지 못했으며, 이 phase의 수정이 운영에서 404를 없애는지로 확인한다.
- 우리 쪽 설정은 원인에서 뺐다: CSP는 `sdk.scdn.co`(스크립트·iframe)와 `api.spotify.com`을 허용하고, Permissions-Policy는 camera·microphone·geolocation만 막는다(운영 응답 헤더로 확인).
- 최신 회의록(2026-12-12 개발팀 회의)에 이 phase와 어긋나는 결정은 없다.

## 범위

### 하는 것

1. **404면 한 번 더**: `playTrack`이 재생 요청의 응답으로 404를 받으면 `DEVICE_RETRY_MS`(1000ms) 기다린 뒤 같은 요청을 한 번 더 보낸다. 두 번째 응답이 2xx면 `playing`, 아니면 `unavailable`. 다시 보내는 것은 한 번뿐이다.
   - 401로 토큰을 새로 받은 뒤의 응답이 404여도 같다. 다시 보낼 때는 마지막에 쓴 토큰을 쓴다.
   - 404가 아닌 실패(403, 5xx, 네트워크 오류)는 지금처럼 바로 `unavailable`이다.
2. **기다리는 동안 곡이 바뀌면 다시 보내지 않는다**: `playTrack`에 `shouldRetry` 콜백을 더한다. 1초 뒤 이 콜백이 false면 보내지 않고 `unavailable`을 돌려준다. 재생기 훅은 "지금도 이 곡을 이 기기에 재생시키려는 중인지"(`startedRef`가 그 곡인지)를 넘긴다. 다른 곡이나 곡 없음으로 바뀌었는데 늦은 재시도가 앞 곡을 다시 트는 일을 막는다.
3. **재생이 시작됐는데 그사이 일시정지했으면 멈춘다**: 재생 요청이 `playing`으로 끝났을 때 지금 대상이 같은 곡이고 `playing`이 false면 재생기를 `pause()` 한다. 1초 기다리는 동안 사용자가 일시정지하면 재시도가 곡을 틀어 화면(일시정지)과 소리가 어긋나기 때문이다. 첫 요청이 가는 중에 일시정지한 경우도 같이 맞춰진다.

### 하지 않는 것

- 재생 요청이 403일 때 그 세션의 Spotify를 끄는 것(BE API.md 4.13절 "연결하지 않은 사용자와 같이 다룬다"). 지금은 그 후보만 건너뛴다. 따로 다룬다.
- 재생 전에 기기로 재생을 옮기는 요청(`PUT /v1/me/player`)이나, 두 번 넘게 다시 보내기.
- 우리 음원 크로스페이드(Phase 35)의 "곡이 겹쳐 들린다"는 의견. 따로 다룬다.
- 화면 문구, 위치 알림, 후보 고르기(`scene-music`).

## 설계

### FSD 배치

| 레이어 | 슬라이스 | 세그먼트 | 만들거나 바꿀 것                                                                                          |
| ------ | -------- | -------- | --------------------------------------------------------------------------------------------------------- |
| shared | —        | api      | `spotify-play.ts`: 404면 1초 뒤 한 번 더, `shouldRetry` 옵션, `DEVICE_RETRY_MS`                           |
| shared | —        | lib      | `spotify/use-spotify-player.ts`: `shouldRetry`를 넘기고, `playing`으로 끝났는데 일시정지 중이면 `pause()` |

- 기다리는 타이머는 `shared/api` 안에만 둔다(CLAUDE.md 코드 규칙은 `pages`~`entities`에서 타이머를 막는다).
- `useSpotifyPlayer`의 인자와 돌려주는 값은 바꾸지 않는다. `playTrack`의 `shouldRetry`는 빠뜨려도 되는 옵션이고, 없으면 언제나 다시 보낸다.

### API

Spotify Web API `PUT https://api.spotify.com/v1/me/player/play?device_id={id}` (BE API.md 4.13절). 요청 형식은 그대로다. 우리 BE 계약은 바뀌지 않는다.

### 화면과 상태

화면은 바뀌지 않는다. 다시 보내는 1초 동안 곡 줄은 지금처럼 그 지정 곡을 그리고, 두 번째도 실패하면 지금처럼 다음 후보로 넘어간다.

### 새 의존성

없음.

## 테스트 계획

| 바꿀 동작                                                                  | 테스트 파일                                     | RED에서 실패할 이유                                                                        |
| -------------------------------------------------------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------ |
| 404면 1초가 지나기 전에는 다시 보내지 않고, 1초 뒤 다시 보내 2xx면 playing | `shared/api/spotify-play.test.ts`               | 지금은 404에서 바로 `unavailable`, 요청이 한 번뿐                                          |
| 다시 보내도 404면 unavailable이고, 세 번째는 보내지 않는다                 | `shared/api/spotify-play.test.ts`               | 요청이 한 번뿐이라 두 번째 호출 확인이 실패                                                |
| 401 → 새 토큰 → 404면 새 토큰으로 다시 보낸다                              | `shared/api/spotify-play.test.ts`               | 세 번째 요청이 없음                                                                        |
| `shouldRetry`가 false면 다시 보내지 않고 unavailable                       | `shared/api/spotify-play.test.ts`               | 옵션이 없어 타입 오류(typecheck)·호출 수가 맞지 않음                                       |
| 403은 다시 보내지 않는다                                                   | `shared/api/spotify-play.test.ts`               | (지금 동작을 고정. 이미 통과)                                                              |
| 기다리는 동안 다른 곡으로 바뀌면 앞 곡을 다시 보내지 않는다                | `shared/lib/spotify/use-spotify-player.test.ts` | 지금은 다시 보내지 않으므로 통과할 수 있다. 재시도를 넣은 뒤 막히는지 확인하려고 함께 쓴다 |
| 404 뒤 다시 보내 재생되면 재생할 수 없다고 알리지 않는다                   | `shared/lib/spotify/use-spotify-player.test.ts` | 지금은 404에서 `onUnavailable`을 부름                                                      |
| 재생 요청이 끝나기 전에 일시정지했으면, 재생된 뒤 `pause()` 한다           | `shared/lib/spotify/use-spotify-player.test.ts` | 지금은 요청이 끝난 뒤 `pause()`를 부르지 않음                                              |

시간은 `vi.useFakeTimers()`로 넘긴다.

## 작업 단계

- [x] 1. 이 문서 승인 후 커밋·푸시
- [x] 2. 위 테스트를 쓰고 실패를 확인해 RED 커밋
- [x] 3. `spotify-play.ts` 구현
- [x] 4. `use-spotify-player.ts` 구현
- [x] 5. `pnpm lint`, `pnpm typecheck`, `pnpm test` 통과 후 커밋·푸시
- [x] 6. 리뷰 계획 → 리뷰 → 결과

## 완료 기준

- [x] `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm test`, `pnpm test:scripts`, `pnpm check:process`가 통과한다.
- [x] 재생 요청이 404면 1000ms 뒤 정확히 한 번 더 보내고, 그 결과로 `playing`/`unavailable`이 정해진다(테스트).
- [x] 404가 아닌 실패는 다시 보내지 않는다(테스트).
- [x] 기다리는 동안 곡이 바뀌거나 없어지면 앞 곡을 다시 보내지 않는다(테스트).
- [x] 재생 요청 중에 일시정지했으면 재생된 뒤 멈춘다(테스트).
- [ ] (실제) 머지·배포 뒤 운영에서 지정 곡이 재생된다. 사용자 확인.

## 위험과 열린 질문

- 1초 뒤에도 기기가 등록되지 않으면 여전히 실패한다. 그때는 지금처럼 다음 후보로 넘어가고, 운영 결과를 보고 기다리는 시간이나 "재생 옮기기 요청" 방식을 다시 정한다.
- 원인이 등록 지연이 아니라 브라우저(Brave 실드 등)라면 이 수정으로 해결되지 않는다. 운영 확인에서 가린다.
- 다시 보내는 1초만큼 지정 곡 시작이 늦어진다(404일 때만).

## 변경 기록

- 2026-12-12: 작성
- 2026-12-12: 리뷰 발견 1 - 같은 곡으로 돌아온 경우에도 앞 요청의 재시도를 막으려고, 훅의 `shouldRetry`를 "그 곡인지"에서 "그 요청이 마지막인지"로 바꿨다
