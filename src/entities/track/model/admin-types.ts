// BE docs/API.md 4.12절 관리자의 적재된 음악 조회 (BE a081d03). 필드 이름은 BE 형식(snake_case) 그대로 둔다.
// 곡의 제목, 아티스트, 길이, 라이선스, 저작자 표기는 버전마다 저장하지 않으므로 옛 버전을 볼 때도 최신 값이다.

/** 곡 목록의 순서. `id`는 곡 ID 오름차순, `recent`는 마지막으로 적재한 곡부터 */
export type TrackSort = 'id' | 'recent'

export type AdminTrackSummary = {
  id: string
  title: string
  artist: string
  duration_ms: number
  license: string
  /** true면 구간이 있어도 검색에 나오지 않는다. BE 담당자가 SQL로만 바꾼다 (BE D-62) */
  is_excluded: boolean
  /** 검색에 쓰이는 최신 버전의 번호 */
  current_version_no: number
  version_count: number
  /** 최신 버전의 구간 수. 0이면 검색에 나오지 않는다 */
  segment_count: number
  /** 처음 적재한 시각 (ISO 8601, UTC) */
  created_at: string
  /** 마지막으로 적재한 시각 */
  updated_at: string
}

export type AdminTrackListResponse = {
  /** `q`에 맞는 곡 전체의 수. `q`가 없으면 적재된 곡 전체의 수 */
  total_count: number
  tracks: AdminTrackSummary[]
}

export type AdminTrackVersion = {
  version_no: number
  /** 검색에 쓰이는 버전이면 true. 한 곡에 하나뿐이다 */
  is_current: boolean
  created_at: string
  segment_count: number
}

export type AdminTrackDetail = {
  id: string
  title: string
  artist: string
  duration_ms: number
  license: string
  attribution: string
  /** 오브젝트 저장소 안의 키 (`audio/<파일 이름>`) */
  storage_key: string
  is_excluded: boolean
  /** 서명된 음원 주소. 요청마다 새로 발급되고 `audio_url_expires_at`에 만료된다. 저장해 두거나 고치지 않는다 (4.7절) */
  audio_url: string
  audio_url_expires_at: string
  created_at: string
  updated_at: string
  /** 번호가 큰 버전부터 */
  versions: AdminTrackVersion[]
}

export type AdminTrackEmbeddingModel = {
  name: string
  dim: number
  /** 이 모델의 벡터가 저장된 구간의 수. 버전의 `segment_count`와 같아야 한다 */
  segment_count: number
}

export type AdminTrackSegment = {
  id: string
  start_ms: number
  end_ms: number
  /** 평가 라벨. 묶음에 담지 않았으면 null (BE D-59) */
  valence: number | null
  arousal: number | null
  tags: string[] | null
  gems: string[] | null
  /** 이 구간의 벡터가 저장된 모델의 이름 (오름차순) */
  embedding_models: string[]
}

export type AdminTrackVersionDetail = {
  track_id: string
  version_no: number
  is_current: boolean
  created_at: string
  segment_count: number
  embedding_models: AdminTrackEmbeddingModel[]
  /** 시작 위치 순, 같으면 id 순 */
  segments: AdminTrackSegment[]
}
