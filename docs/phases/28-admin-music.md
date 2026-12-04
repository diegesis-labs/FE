# Phase 28: 음악 묶음 적재 결과와 관리자의 적재된 음악 보기

- 상태: 승인됨
- 선행 phase: [27 TDD 체제](27-tdd.md) (PR [#63](https://github.com/diegesis-labs/FE/pull/63) 머지 뒤 `origin/main`에서 시작)
- 관련 이슈: [#64](https://github.com/diegesis-labs/FE/issues/64)
- 짝 BE Epic: Epic 5 음악 (계약 PR [diegesis-labs/BE#25](https://github.com/diegesis-labs/BE/pull/25), `a081d03`으로 머지됨)
- 브랜치: `feat/64-admin-music`
- 계획 커밋: `b79d21a`
- 구현 커밋: (구현 완료 후 커밋 해시)
- 리뷰 문서: [28-admin-music-review.md](../reviews/28-admin-music-review.md) (리뷰 단계에서 작성)

## 목표

1. 관리자가 음악 묶음을 올리면, 성공 화면에서 몇 곡이 새로 들어왔고 구간이 몇 개 저장됐는지 보고, 적재한 곡으로 바로 이동할 수 있다.
2. 관리자가 적재된 곡을 찾아(곡 ID, 제목, 아티스트) 열고, 버전마다 저장된 구간을 보고, 구간을 실제 음원으로 들어 볼 수 있다.

## 배경

- 2026-12-04 BE 계약 PR [#25](https://github.com/diegesis-labs/BE/pull/25)가 머지됐다. 음악 묶음의 적재 응답(API.md 4.9절), 관리자의 음악 조회 세 경로(4.12절), 서명된 음원 주소의 형태와 CORS(4.7절, INFRA.md 3.3절)를 정했다. FE 리뷰에서 요청한 다섯 가지(주소 형태, 버킷 CORS, `music.tracks`, `sort`, `q`)가 `bb1eb2e`로 반영됐다.
- 지금 FE의 `BundleUploadResponse`는 `bundle_type: 'book'`만 받는다. BE가 음악 묶음을 받기 시작하면 성공 화면이 `book`이 없어 깨진다. 이 phase에서 먼저 막는다.
- 운영 CSP는 `default-src 'self'`라서 R2의 음원을 막는다. 4.7절대로 `media-src`에 `https://*.r2.cloudflarestorage.com`을 더한다.
- 2026-12-01 전체 회의, 2026-12-03 개발팀 회의 (2026-12-04에 읽음): 구간 단위로 검색하고 구간이 끝나면 멈춘다(관리자 화면의 구간 듣기도 같은 규칙). 12-03 회의의 페이지 뷰·글자 크기 결정은 리더의 위치 알림 쪽 일이라 이번 범위가 아니다. 그 밖에 이번 응답을 바꾸는 결정은 없다.
- BE는 아직 Epic 5를 구현하지 않았다. 운영의 `/api/admin/tracks`는 404이고 음악 묶음은 422로 거부되므로, BE보다 먼저 머지해도 깨지는 화면은 없다. 화면이 BE 없이 동작하는지는 목으로 확인한다.

## 범위

### 하는 것

**A. 적재 응답 (4.9절)**

1. `BundleUploadResponse`를 `bundle_type`으로 나뉘는 합 타입(`book` | `music`)으로 바꾼다.
2. 음악 묶음의 성공 화면: 곡 수, 새 곡 수, 구간 수, 적재한 곡 목록(곡 ID와 버전, 각 버전 화면으로 링크). 목록이 길면 앞의 20곡만 보이고 나머지는 "적재된 음악"의 최근 순으로 안내한다. `ignored_fields`, `normalized_embeddings`는 책과 같은 블록을 쓴다.

**B. 관리자의 적재된 음악 보기 (4.12절)**

3. `/admin/tracks`: 적재된 곡 목록. 찾기(`q`), 순서(`id` | `recent`), 페이지 나누기(한 페이지 50곡). 세 값은 주소의 쿼리(`?q=&sort=&page=`)에 둬서 뒤로 가기와 새로고침에도 유지한다.
4. `/admin/tracks/:trackId`: 곡 정보(라이선스, 저작자 표기, 저장소 키, 검색 제외 여부), 음원 플레이어, 버전 목록.
5. `/admin/tracks/:trackId/versions/:versionNo`: 버전 요약(모델별 벡터 수), 구간 목록(시작·끝, 길이, 라벨, 벡터 모델). 구간마다 "듣기" 버튼을 두고, 누르면 그 구간의 시작부터 재생해 끝에서 멈춘다.
6. 음원 주소가 만료돼 재생에 실패하면 "음원 주소를 다시 받기" 버튼으로 곡 정보를 다시 받는다 (주소를 저장해 두지 않는다, 4.7절).
7. `/admin` 첫 화면에 "적재된 음악" 링크를 둔다.

**C. 배포 설정, 목, 문서**

8. `deploy/nginx/snippets/csp.conf`에 `media-src 'self' https://*.r2.cloudflarestorage.com`을 더한다. `media-src`를 두면 미디어에 `default-src 'self'`가 쓰이지 않으므로, 데모 모드(`fe-pr`, CSP가 붙은 채 목으로 동작)의 목 음원을 위해 `'self'`를 함께 적는다. `connect-src`는 음원을 `fetch`로 받지 않으므로 바꾸지 않는다.
9. 목: 음악 조회 세 경로, 음악 묶음 성공 시나리오(`bundle-music`), 곡이 없는 시나리오(`empty`). 목의 `audio_url`은 MSW가 만들어 주는 짧은 WAV다 (저장소에 음원 파일을 넣지 않는다).
10. `docs/architecture.md`의 목 설명과 CSP 설명을 고친다.

### 하지 않는 것

- BE 레포의 모든 파일
- 리더의 음악 재생: 위치 알림(4.7절), 반응 기록(4.8절), 후보 고르기, 크로스페이드, 저작자 표기, Spotify(`designated`). 리더 phase에서 따로 한다
- 곡의 검색 제외(`is_excluded`) 바꾸기, 버전 되돌리기, 삭제 (BE API가 없다. `is_excluded`는 BE가 SQL로만 바꾼다, D-62)
- 음원 파일 올리기 (AI팀이 저장소에 직접 올린다, AI_CONTRACT.md 3.5절)
- 파형 보기, 구간을 타임라인에 그리기. 구간 목록과 "듣기"로 충분한지 먼저 써 본다
- Web Audio 연결(`crossOrigin`). 관리자 화면은 `<audio>`로 그대로 재생한다
- 실제 BE에서 확인. BE Epic 5가 `main`에 머지된 뒤 리뷰 문서의 후속 절로 한다

## 설계

### FSD 배치

| 레이어   | 슬라이스              | 세그먼트            | 만들거나 바꿀 것                                                                                           |
| -------- | --------------------- | ------------------- | ---------------------------------------------------------------------------------------------------------- |
| entities | `track`               | model, api          | 새 슬라이스. 관리자 조회 타입(`AdminTrackSummary`, `AdminTrackDetail`, `AdminTrackVersionDetail` 등)과 쿼리 |
| pages    | `admin`               | model, api, ui      | 응답 합 타입, `UploadSuccess`를 책·음악으로 나누기, 업로드 뒤 곡 조회 무효화, "적재된 음악" 링크           |
| pages    | `admin-tracks`        | model, ui           | 새 슬라이스. 목록, 찾기 폼, 순서, 페이지 이동. 주소의 쿼리를 읽고 쓰는 순수 함수                           |
| pages    | `admin-track`         | ui                  | 새 슬라이스. 곡 정보, 플레이어, 버전 목록                                                                  |
| pages    | `admin-track-version` | model, ui           | 새 슬라이스. 구간 목록과 구간 듣기. 구간 끝에서 멈출지 판정하는 순수 함수                                  |
| shared   | -                     | config, lib         | `adminRoutes`에 곡 경로 셋, `formatDuration`(ms → `3:04`)                                                  |
| app      | -                     | router, mocks       | `/admin/tracks` 아래 세 라우트, 목                                                                         |
| (배포)   | -                     | `deploy/nginx`      | CSP `media-src`                                                                                            |

- 곡 조회 타입과 쿼리는 세 페이지가 함께 쓰므로 `entities/track`에 둔다. 쿼리 키는 `['admin', 'tracks', ...]`로 시작한다. 목록 키에는 `{ q, sort, page }`를 넣는다. 나중에 리더의 후보 곡 타입도 이 슬라이스에 둔다.
- 곡 상세의 `audio_url`은 요청마다 새로 발급되고 1시간 뒤 만료된다. 곡 상세 쿼리는 `staleTime`을 짧게(기본값) 두고, 재생 실패(`<audio>`의 `error` 이벤트)에서 다시 받는다.
- 구간 듣기: 버전 화면은 곡 상세(음원 주소)와 버전(구간)을 둘 다 받는다. "듣기"를 누르면 이벤트 처리기에서 `audio.currentTime = start_ms / 1000` 후 `play()`, `timeupdate` 처리기에서 끝을 지났는지 순수 함수로 판정해 `pause()`한다. `useEffect`와 타이머는 쓰지 않는다. `timeupdate`는 약 0.25초 간격이라 최대 그만큼 늦게 멈출 수 있다 (관리자 확인용이라 받아들인다).
- 버전 화면에서 사용자가 플레이어를 직접 움직이면(seek) 구간 듣기를 끝낸다. 지금 듣는 구간은 행에 표시하고 `aria-pressed`로 알린다.

### API

근거는 BE `a081d03`의 API.md다.

**적재 (4.9절)**: `POST /api/admin/bundles`. 성공 응답은 `bundle_type`이 `book`이면 `book`, `music`이면 `music`을 담는다.

```ts
type MusicBundleResult = {
  track_count: number // 새 버전이 만들어진 곡의 수
  new_track_count: number // 그 가운데 처음 적재한 곡
  segment_count: number
  tracks: { id: string; version_no: number }[] // 곡 ID 오름차순, 길이 = track_count
}
```

**조회 (4.12절)**

| 경로                                             | 쓰는 화면                  |
| ------------------------------------------------ | -------------------------- |
| `GET /api/admin/tracks?limit&offset&sort&q`      | `/admin/tracks`            |
| `GET /api/admin/tracks/{track_id}`               | 곡 화면, 버전 화면(음원)   |
| `GET /api/admin/tracks/{track_id}/versions/{n}`  | 버전 화면                  |

- 목록: `limit`은 50 고정, `offset = (page - 1) * 50`. `q`는 앞뒤 공백을 떼고 비었으면 보내지 않는다. 100자를 넘으면 보내기 전에 폼에서 막는다(입력 `maxLength=100`).
- 에러: 401·403은 기존 관문 처리, 404는 "곡(버전)을 찾을 수 없습니다", 400은 주소의 쿼리가 잘못된 것이므로 기본값으로 되돌리는 링크를 보인다. 주소의 `page`, `sort`가 형식에 맞지 않으면 BE에 보내기 전에 기본값으로 읽는다.
- `page`가 마지막 페이지를 넘으면(`offset >= total_count`) 빈 목록이 오므로 "이 페이지에는 곡이 없습니다"와 첫 페이지 링크를 보인다.

### 화면과 상태

| 화면       | 로딩                    | 빈 상태                                                   | 에러                             |
| ---------- | ----------------------- | --------------------------------------------------------- | -------------------------------- |
| 곡 목록    | `role="status"` 문구    | 적재된 곡 없음 / 찾은 곡 없음(찾는 말 지우기 링크)         | `ErrorState`와 다시 시도         |
| 곡         | 같은 방식               | 해당 없음                                                 | 404 문구, `ErrorState`           |
| 버전       | 같은 방식               | 구간이 없는 버전: "이 버전에는 구간이 없어 검색에 나오지 않습니다" | 404 문구, `ErrorState`           |
| 업로드 성공 | 해당 없음               | `new_track_count`가 0이면 "모두 기존 곡의 새 버전입니다"   | 기존 실패 안내 그대로            |

- 검색 제외 곡(`is_excluded`)과 구간이 0인 곡은 목록과 곡 화면에 "검색 제외", "구간 없음"으로 표시한다. 색만으로 구분하지 않고 글자로 적는다.
- 페이지 위치 표시(breadcrumb)는 기존 `PageTrail`로 `관리자 › 적재된 음악 › 곡 › 버전 N`.

### 새 의존성

없음. `<audio>`와 기존 shadcn 컴포넌트(`table`, `button`)로 만든다. 입력창이 필요하면 `pnpm dlx shadcn@latest add input`으로 받고 디자인 시스템 4장에 맞게 고친다.

## 테스트 계획

| 바꿀 동작                                                                                     | 테스트 파일                                                    | RED에서 실패할 이유               |
| --------------------------------------------------------------------------------------------- | -------------------------------------------------------------- | --------------------------------- |
| 목록 쿼리가 `limit=50`, `offset`, `sort`, 공백 뗀 `q`를 붙여 부르고, 빈 `q`·기본 `sort`는 빼다 | `entities/track/api/admin-track-queries.test.ts`               | 모듈이 없다                       |
| 곡·버전 쿼리가 곡 ID를 인코딩해 부르고, 쿼리 키가 `['admin', 'tracks', ...]`이다                | 같은 파일                                                      | 모듈이 없다                       |
| 주소의 쿼리 → `{ q, sort, page }`: 기본값, 잘못된 `sort`·`page`(0, 음수, 소수, 글자)는 기본값  | `pages/admin-tracks/model/track-list-params.test.ts`           | 함수가 없다                       |
| `{ q, sort, page }` → 주소의 쿼리: 기본값은 빼고, `q`가 바뀌면 `page`를 1로                     | 같은 파일                                                      | 함수가 없다                       |
| 구간 듣기 판정: 끝(`end_ms`)에 닿거나 지나면 멈춤, 구간 밖으로 seek하면 듣기 끝                 | `pages/admin-track-version/model/segment-playback.test.ts`     | 함수가 없다                       |
| `formatDuration`: 0 → `0:00`, 184000 → `3:04`, 3600000 이상 → `1:00:00`                       | `shared/lib/format/format-duration.test.ts`                    | 함수가 없다                       |
| 업로드 결과 요약: 음악이면 앞 20곡과 남은 수, 새 곡 수 문구                                      | `pages/admin/model/upload-summary.test.ts`                     | 함수가 없다                       |
| 업로드에 성공하면 관리자 곡 조회(`['admin', 'tracks']`)도 다시 받는다. 책 쪽 무효화는 그대로 | `pages/admin/api/use-upload-bundle.test.ts`                     | 곡 조회를 무효화하지 않는다       |

- `.tsx`와 `types.ts`, `app/mocks`, `shared/config`는 TDD 대상이 아니다. 화면은 목으로 브라우저에서 확인하고 리뷰 문서에 남긴다.

## 작업 단계

- [x] 1. 이슈(#64)를 만들고 `origin/main`(phase 27 머지 뒤)에서 브랜치를 판다. 이 문서를 승인받아 커밋·푸시
- [x] 2. RED: 위 테스트 일곱 묶음을 쓰고 실패를 확인해 커밋
- [ ] 3. `entities/track` 타입과 쿼리, `formatDuration`, `adminRoutes` 곡 경로
- [ ] 4. 적재 응답 합 타입과 음악 성공 화면, 목 `bundle-music`
- [ ] 5. `/admin/tracks` 목록(찾기, 순서, 페이지)과 목
- [ ] 6. 곡 화면, 버전 화면, 구간 듣기, 만료 뒤 다시 받기와 목의 WAV
- [ ] 7. CSP `media-src`, `docs/architecture.md`
- [ ] 8. `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm test`, `pnpm test:scripts`, `pnpm check:process` 통과 후 커밋·푸시
- [ ] 9. 리뷰 계획 → 리뷰 → 결과

## 완료 기준

- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm test`, `pnpm test:scripts`가 통과한다.
- [ ] 목 `bundle-music`으로 올리면 곡 수·새 곡 수·구간 수와 곡 목록이 보이고, 곡 링크가 그 곡의 그 버전 화면으로 간다. 책 묶음 성공 화면은 전과 같다.
- [ ] `/admin/tracks`에서 찾기·순서·페이지를 바꾸면 주소가 바뀌고, 새로고침·뒤로 가기 뒤에도 같은 목록이 보인다.
- [ ] 곡 화면에서 음원이 재생되고, 버전 화면에서 "듣기"를 누르면 그 구간의 시작부터 재생돼 끝에서 멈춘다.
- [ ] 재생 실패 뒤 "음원 주소를 다시 받기"를 누르면 곡 정보를 다시 받아 재생할 수 있다.
- [ ] 곡이 없을 때, 찾은 곡이 없을 때, 404, 500에서 각각 정해진 문구가 보인다.
- [ ] 운영 CSP의 `media-src`가 `'self' https://*.r2.cloudflarestorage.com`이고, 다른 지시문은 그대로다.
- [ ] 키보드만으로 찾기, 순서, 페이지 이동, 구간 듣기를 할 수 있고, 지금 듣는 구간이 글자와 `aria-pressed`로 드러난다.
- [ ] 화면 색은 의미 토큰만 쓴다.

## 위험과 열린 질문

- 실제 R2 주소로 재생되는지(CSP, CORS)는 BE Epic 5 배포 전에는 확인할 수 없다. 배포 뒤 리뷰 문서의 후속 절에서 확인한다.
- MSW가 만든 WAV가 `Range` 요청 없이도 브라우저에서 seek되는지 구현 때 확인한다. 안 되면 목에서만 쓰는 짧은 음원 파일을 `public/`에 두는 것으로 바꾸고 이 문서를 고친다.
- 음악 묶음 하나의 곡이 수백 개일 수 있다. 성공 화면은 앞 20곡만 보이고 목록 화면으로 넘긴다.

## 변경 기록

- 2026-12-04: 작성
- 2026-12-04: 승인, 계획 커밋 기록. `formatDuration` 테스트는 기존 파일 이름(`format-date-time.test.ts`)에 맞춰 새 파일 `format-duration.test.ts`로 둔다
- 2026-12-04: 계획 변경 - 쿼리의 기본 `staleTime`이 30초라 음악 묶음을 올린 직후 곡 목록이 옛 값으로 보인다. 업로드 성공 때 곡 조회도 무효화하도록 `use-upload-bundle.ts`를 범위에 넣고, 이 파일에 테스트가 없어 테스트를 새로 쓴다
- 2026-12-04: 계획 변경 - CSP `media-src`에 `'self'`도 넣는다. `media-src`를 따로 두면 `default-src 'self'`가 미디어에 쓰이지 않아, CSP가 붙은 PR 미리보기에서 목 음원(`/mock-audio/`)이 막힌다. 지금도 `default-src`로 허용되는 출처라 허용 범위가 넓어지지 않는다
