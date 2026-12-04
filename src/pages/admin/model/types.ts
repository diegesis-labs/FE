// BE docs/API.md 4.9절 (BE a081d03). 필드 이름은 BE 형식(snake_case) 그대로 둔다.

export type IgnoredField = {
  file: string
  field: string
}

export type NormalizedEmbedding = {
  /** 벡터 파일의 이름 */
  file: string
  /** 이 파일에서 BE가 정규화한 벡터의 수 */
  count: number
}

type BundleUploadCommon = {
  /** 규격에 없어서 저장하지 않은 필드. 적재는 성공했다 */
  ignored_fields: IgnoredField[]
  /** 길이가 1이 아니어서 BE가 정규화해 저장한 벡터. 적재는 성공했다 */
  normalized_embeddings: NormalizedEmbedding[]
}

export type BookBundleResult = {
  id: string
  /** 1이면 새 책, 2 이상이면 기존 책의 새 버전 */
  version_no: number
}

export type MusicBundleResult = {
  /** 묶음에 들어 있어서 새 버전이 만들어진 곡의 수 */
  track_count: number
  /** 그 가운데 처음 적재한 곡의 수 */
  new_track_count: number
  /** 이번에 저장한 구간의 수 */
  segment_count: number
  /** 이번에 적재한 곡. 곡 ID 오름차순이고 길이는 `track_count`와 같다 */
  tracks: { id: string; version_no: number }[]
}

/** `POST /api/admin/bundles`의 성공 응답. `bundle_type`에 따라 `book`이나 `music` 하나만 담는다 */
export type BundleUploadResponse =
  | ({ bundle_type: 'book'; book: BookBundleResult } & BundleUploadCommon)
  | ({ bundle_type: 'music'; music: MusicBundleResult } & BundleUploadCommon)

/** 422 `BUNDLE_INVALID`의 `detail` 항목 */
export type BundleIssue = {
  /** 특정 파일을 가리킬 수 없으면 빈 문자열 */
  file: string
  /** 1부터 센다. `manifest.json`이나 Parquet처럼 줄을 가리킬 수 없으면 없다(null도 같게 본다) */
  line_no?: number | null
  reason: string
}
