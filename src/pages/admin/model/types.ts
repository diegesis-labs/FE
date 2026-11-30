// BE docs/API.md 4.9절 (diegesis-labs/BE#17의 5ad63d7). 필드 이름은 BE 형식(snake_case) 그대로 둔다.

export type IgnoredField = {
  file: string
  field: string
}

/** `POST /api/admin/bundles`의 성공 응답. 음악 묶음은 BE Epic 5 전까지 422로 거부된다. */
export type BundleUploadResponse = {
  bundle_type: 'book'
  book: {
    id: string
    /** 1이면 새 책, 2 이상이면 기존 책의 새 버전 */
    version_no: number
  }
  /** 규격에 없어서 저장하지 않은 필드. 적재는 성공했다 */
  ignored_fields: IgnoredField[]
}

/** 422 `BUNDLE_INVALID`의 `detail` 항목 */
export type BundleIssue = {
  /** 특정 파일을 가리킬 수 없으면 빈 문자열 */
  file: string
  /** 1부터 센다. `manifest.json`이나 Parquet처럼 줄을 가리킬 수 없으면 없다(null도 같게 본다) */
  line_no?: number | null
  reason: string
}
