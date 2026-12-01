# Phase 24: BE 계약에 맞추기 (묶음 적재 응답, 책 필드 이름)

- 상태: 완료
- 선행 phase: [22 관리자 화면에서 책 묶음 올리기](22-admin-book-bundle.md), [23 CSP와 목 API 운영 분리](23-fe-security-hardening.md) (둘 다 `main`에 머지됨)
- 관련 이슈: [#53](https://github.com/diegesis-labs/FE/issues/53). 묶음 부분은 [#49](https://github.com/diegesis-labs/FE/issues/49)에 이어진다
- 짝 BE Epic: Epic 3 [diegesis-labs/BE#19](https://github.com/diegesis-labs/BE/issues/19) (구현 전), Epic 4 책 조회 (이슈 없음)
- 브랜치: `fix/53-be-contract-sync` (`origin/main` `dbfbf20`에서 시작)
- 계획 커밋: `56f87e4` (계획 변경 `6b71572`, `dae3b83`)
- 구현 커밋: `36a6175` (리뷰 반영 `3ea74f1`)
- 리뷰 문서: [24-be-contract-sync-review.md](../reviews/24-be-contract-sync-review.md)

## 목표

FE의 타입, 화면, 목을 BE `main`(`6684fd6`)의 API.md에 맞춘다. BE가 문서대로 묶음 적재와 책 조회를 구현하면, 응답 형식 때문에 FE를 다시 고치지 않아도 되게 한다.

## 배경

2026-12-01에 BE `main`(`6684fd6`)의 API.md 4.3절, 4.5절, 4.6절, 4.9절을 FE와 비교했다. 4.3절(`GET /api/me`)은 같고, 나머지에서 다른 점을 찾았다.

1. **묶음 적재 (4.9절)**: phase 22가 마지막으로 비교한 `77f175e` 뒤에 [BE PR #18](https://github.com/diegesis-labs/BE/pull/18)이 머지됐다. 성공 응답에 `normalized_embeddings: [{ file, count }]`가 생겼다. BE는 관리자 화면이 `ignored_fields`처럼 보여 주기를 바란다. 지금 화면은 이 값을 무시하므로 적재는 되지만, 벡터가 정규화된 것을 올린 사람이 알 수 없다.
2. **책 조회 (4.5절, 4.6절)**: 필드 이름 세 개가 다르다. 4.5절의 이름은 2026-11-24(`1dd4f3a`)부터 문서에 있었다. 목도 FE 타입을 써서 그동안 드러나지 않았다.

   | 위치                          | 지금 FE          | BE API.md            |
   | ----------------------------- | ---------------- | -------------------- |
   | `chapters[]`, `last_position` | `first_sentence` | `first_sentence_idx` |
   | `chapters[]`                  | `last_sentence`  | `last_sentence_idx`  |
   | 챕터 본문의 `paragraphs[]`    | `paragraph_no`   | `paragraph_idx`      |

   이대로 BE를 연결하면 리더의 기준 문장이 `undefined`가 되어, 이어 읽기와 챕터 이동이 제대로 동작하지 않는다. 문단의 React key도 모두 `undefined`가 된다.

지금 운영에서 깨진 화면은 없다. BE에는 아직 두 API가 없다. 운영의 `/api/openapi.json`에는 헬스체크, 로그인, 로그아웃, `/api/me`만 있다.

2026-12-01 전체 회의 문서(2026-12-01에 읽음)는 아직 안건만 있고 결정이 없다. 안건인 평가 라벨과 Spotify는 이번 범위의 응답을 바꾸지 않는다. 텍스트팀의 업로드 계약도 안건이므로, 묶음 응답이 또 바뀌면 이 계획을 먼저 고친다.

## 범위

### 하는 것

1. 묶음 적재의 성공 응답 타입에 `normalized_embeddings`를 더하고, 성공 화면에 보여 준다
2. 책 응답의 필드 이름 세 개를 BE와 같게 바꾼다 (타입, 리더, 목)
3. 목의 업로드 응답에 `normalized_embeddings`를 더한다 (있는 경우와 빈 목록)
4. 묶음 타입의 주석에 적은 계약 버전을 `6684fd6`으로 고친다
5. `docs/architecture.md` 3장의 목 업로드 설명에 정규화한 벡터를 더한다

### 하지 않는 것

- BE 레포의 모든 파일
- 업로드 요청, 30MB 확인, 422·413 처리. 계약은 그대로다. 422는 사례만 늘었고, 1MB는 FE와 같이 1024×1024바이트다
- `book.id` 형식과 벡터 검사. BE가 검증하고 422로 알린다
- 5xx 안내 문구 (열린 질문 1)
- 위치 알림(4.7절)과 음악 재생
- OpenAPI로 타입 자동 생성. BE가 두 API를 구현한 뒤 검토한다
- 실제 BE에 올려 보는 확인. Epic 3 구현 뒤 [phase 22](22-admin-book-bundle.md)의 단계 8에서 한다
- 끝난 phase 문서([07](07-book-reader.md))에 적힌 옛 필드 이름. 당시의 기록이라 고치지 않는다

## 설계

### FSD 배치

| 레이어   | 슬라이스      | 세그먼트       | 만들거나 바꿀 것                                                                |
| -------- | ------------- | -------------- | ------------------------------------------------------------------------------- |
| entities | `book`        | model          | `ChapterMeta`, `ReadingPosition`, `Paragraph`의 필드 이름                       |
| pages    | `book-reader` | lib, model, ui | `resolve-position.ts`, `use-reader.ts`, `ChapterBody.tsx`에서 새 필드 이름 쓰기 |
| pages    | `admin`       | model, ui      | `NormalizedEmbedding` 타입, 복사할 글을 만드는 함수, `UploadSuccess.tsx`의 안내 |
| app      | -             | `mocks/`       | `handlers.ts`의 책 응답과 업로드 응답                                           |

### API

```ts
export type NormalizedEmbedding = {
  /** 벡터 파일의 이름 */
  file: string
  /** 이 파일에서 BE가 정규화한 벡터의 수 */
  count: number
}

// BundleUploadResponse에 더한다. 정규화한 벡터가 없으면 빈 목록이다.
normalized_embeddings: NormalizedEmbedding[]
```

- 계약에서 항상 있는 필드이므로 선택(`?`)으로 두지 않는다. 묶음 적재 API는 아직 배포된 적이 없어서 예전 응답과 맞출 필요도 없다.
- 책 필드는 이름만 바꾼다. 옛 이름을 함께 받는 변환 코드는 만들지 않는다.

### 화면과 상태

`UploadSuccess`에서 `ignored_fields` 안내 다음에 같은 모양의 영역을 둔다. `normalized_embeddings`가 빈 목록이면 보이지 않는다.

- 제목: "정규화해서 저장한 벡터가 N개 있습니다" (N은 모든 파일의 `count`를 더한 값)
- 설명: "길이가 1이 아니어서 BE가 정규화했습니다. 적재는 끝났으니 다시 올리지 않아도 됩니다. 다음 묶음부터는 정규화한 벡터를 넣어 주세요."
- 목록: `scene_embeddings.muq-mulan.parquet · 12개`
- "벡터 목록 복사" 버튼: 한 줄에 파일 하나 (`scene_embeddings.muq-mulan.parquet 12개`). 텍스트팀에 전할 때 쓴다

두 영역이 함께 보일 때 복사 버튼을 이름으로 구분할 수 있게, `ignored_fields`의 버튼도 "목록 복사"에서 "필드 목록 복사"로 바꾼다.

리더의 화면과 동작은 바뀌지 않는다. 로딩, 에러, 업로드 실패 화면도 그대로다.

### 목

업로드 시나리오의 이름은 바꾸지 않는다.

- 기본값(새 버전): `ignored_fields` 1개와 `normalized_embeddings` 1개를 함께 준다.
- `bundle-new`(새 책): 둘 다 빈 목록을 준다.

목과 화면이 같은 타입을 쓰므로 타입 검사만으로는 BE와 같은지 알 수 없다. 리뷰에서 목의 응답을 BE API.md의 예시와 직접 비교한다.

### 새 의존성

없음

## 작업 단계

- [x] 1. 책 타입의 필드 이름을 바꾸고, 리더와 목을 맞춘다.
- [x] 2. `normalized_embeddings`의 타입, 복사할 글, 성공 화면, 목을 만든다.
- [x] 3. 목으로 업로드 성공 화면과 리더를 확인한다.

## 완료 기준

- [x] `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm test:scripts`가 통과한다.
- [x] 목의 책 목록, 책 정보, 챕터 본문, 업로드 성공 응답의 필드 이름과 값의 형식이 BE `6684fd6`의 API.md 4.5절, 4.6절, 4.9절 예시와 같다 (목의 실제 응답으로 비교).
- [x] `src/`에 `first_sentence`, `last_sentence`, `paragraph_no`가 남아 있지 않다 (`_idx`가 붙은 이름은 제외).
- [x] 기본 시나리오로 올리면 무시한 필드와 정규화한 벡터의 안내가 모두 보이고, 복사한 글이 화면의 파일, 개수와 같다.
- [x] `bundle-new`로 올리면 두 안내가 모두 보이지 않는다.
- [x] 파일이 여러 개인 응답에서 제목의 개수는 모든 `count`의 합이고, 긴 파일 이름이 375px 화면을 넘치지 않는다 (임시로 바꾼 응답으로 확인).
- [x] 업로드 실패(`bundle-invalid`, `bundle-too-large`, `bundle-error`, `bundle-offline`) 화면이 지금과 같다.
- [x] 리더에서 이어 읽기(「봄·봄」 2장의 여섯 번째 문장), `?chapter=N&s=M`으로 열기, 앞뒤 챕터로 넘기기(이전 챕터는 마지막 쪽), 목차로 이동하기가 지금과 같다. 콘솔에 React key 경고가 없다.
- [x] 성공 화면이 라이트와 다크 모두에서 읽기 쉽다.
- [x] BE 레포, `package.json`, `pnpm-lock.yaml`, 배포 설정이 바뀌지 않았다.

## 위험과 열린 질문

1. **5xx 안내를 나눌지.** BE#18은 저장 중 문제가 생기면 모두 되돌리고 `500 INTERNAL_ERROR`를 응답한다고 정했다. FE는 모든 5xx에서 "이미 저장됐을 수 있습니다"라고 안내한다. 커밋한 뒤 응답을 만들다가 실패한 경우나 중간 서버의 502·504에서는 저장됐을 수 있으므로, 이번에는 그대로 둔다. 바꾸려면 BE가 `INTERNAL_ERROR`이면 언제나 저장되지 않는다고 보장하는지 먼저 확인한다.
2. **BE의 구현이 문서와 다를 수 있다.** API.md는 구현 전의 초안이고, 구현한 뒤에는 `/api/openapi.json`이 기준이다. Epic 3과 Epic 4가 배포되면 다시 비교한다.
3. **BE보다 먼저 머지해도 된다.** 두 API가 아직 없어서 운영에서 이 응답을 받는 화면이 없다.

## 변경 기록

- 2026-12-01: 작성, 사용자 승인
- 2026-12-01: 계획 변경. `docs/architecture.md`가 목의 기본 업로드 응답을 설명하고 있어서, 범위에 문서 수정(5번)을 더했다.
- 2026-12-01: 계획 변경. 두 영역의 복사 버튼 이름이 모두 "목록 복사"라서 화면 낭독기로 구분할 수 없었다. "필드 목록 복사"와 "벡터 목록 복사"로 나눈다.
- 2026-12-01: 리뷰 통과. 좁은 화면에서 벡터 수가 두 줄로 나뉘는 것을 고쳤다 (`3ea74f1`). 실제 BE 확인은 phase 22의 단계 8에 남아 있다.
