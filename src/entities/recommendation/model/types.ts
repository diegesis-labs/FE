/**
 * 위치 알림의 요청과 응답 (BE docs/API.md 4.7절). BE 형식 그대로 snake_case로 둔다.
 */

export type PositionRequest = {
  chapter_no: number
  first_sentence_idx: number
  last_sentence_idx: number
  /** 지금 재생 중인 후보의 ID. 재생 중인 곡이 없으면 null */
  current_recommendation_id: string | null
}

/** 후보가 뽑힌 이유: 본문에 언급된 곡(Spotify) 또는 장면 벡터로 고른 우리 음원의 구간 */
export type SelectionReason = 'designated' | 'embedding'

export type CandidateSegment = { start_ms: number; end_ms: number }

/**
 * 후보의 곡. 그 후보에 해당하지 않는 필드는 null이다.
 * `designated`면 `id`·`audio_url*`·`duration_ms`·`segment`·`license`·`attribution`이 null,
 * `embedding`이면 `spotify_track_id`가 null이다.
 */
export type CandidateTrack = {
  id: string | null
  title: string
  artist: string | null
  spotify_track_id: string | null
  audio_url: string | null
  audio_url_expires_at: string | null
  duration_ms: number | null
  segment: CandidateSegment | null
  license: string | null
  attribution: string | null
  liked: boolean
}

export type Candidate = {
  recommendation_id: string
  selection_reason: SelectionReason
  track: CandidateTrack
}

/** `play`: 지금 곡을 멈추고 후보 가운데 하나를 튼다. `keep`: 지금 곡을 그대로 둔다. */
export type PositionResponse = { action: 'keep' } | { action: 'play'; candidates: Candidate[] }
