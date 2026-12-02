// BE docs/API.md 4.11절 관리자의 적재된 책 조회 (BE#21 a9f0570). 필드 이름은 BE 형식(snake_case) 그대로 둔다.
// 책의 제목, 저자, 언어는 버전마다 저장하지 않으므로 옛 버전을 볼 때도 최신 값이다.

import type { ChapterMeta, Paragraph } from './types'

export type AdminBookSummary = {
  id: string
  title: string
  /** 묶음에 저자를 적지 않았으면 null */
  author: string | null
  language: string
  /** 독자에게 보이는 최신 버전의 번호 */
  current_version_no: number
  /** 저장된 버전의 수 */
  version_count: number
  /** 처음 적재한 시각 (ISO 8601, UTC) */
  created_at: string
  /** 마지막으로 적재한 시각 */
  updated_at: string
}

export type AdminBookListResponse = {
  books: AdminBookSummary[]
}

export type AdminBookVersion = {
  version_no: number
  /** 독자에게 보이는 버전이면 true. 한 책에 하나뿐이다 */
  is_current: boolean
  /** 이 버전을 적재한 시각 */
  created_at: string
}

export type AdminBookDetail = {
  id: string
  title: string
  author: string | null
  language: string
  created_at: string
  updated_at: string
  /** 번호가 큰 버전부터 */
  versions: AdminBookVersion[]
}

export type AdminChapterMeta = ChapterMeta & {
  /** 이 챕터의 문장 범위와 한 문장이라도 겹치는 장면의 수. 경계를 넘는 장면은 두 챕터에서 모두 센다 */
  scene_count: number
}

export type AdminEmbeddingModel = {
  name: string
  dim: number
  /** 이 모델의 벡터가 저장된 장면의 수. 버전의 scene_count와 같아야 한다 */
  scene_count: number
}

export type AdminBookVersionDetail = {
  book_id: string
  version_no: number
  is_current: boolean
  created_at: string
  chapter_count: number
  sentence_count: number
  scene_count: number
  chapters: AdminChapterMeta[]
  embedding_models: AdminEmbeddingModel[]
}

export type MentionedTrack = {
  title: string
  /** 묶음에 적지 않았거나 null로 적었으면 null */
  artist: string | null
}

export type Scene = {
  /** 묶음의 scenes.jsonl에 적은 ID */
  id: string
  /** 챕터의 범위에 맞춰 자르지 않은 값이다. 챕터 밖으로 나갈 수 있다 */
  start_sentence_idx: number
  end_sentence_idx: number
  caption: string
  /** 평가 라벨. 묶음에 담지 않았으면 null */
  valence: number | null
  arousal: number | null
  tags: string[] | null
  gems: string[] | null
  mentioned_tracks: MentionedTrack[]
  /** 이 장면의 벡터가 저장된 임베딩 모델의 이름 */
  embedding_models: string[]
}

export type AdminChapter = {
  book_id: string
  version_no: number
  chapter_no: number
  title: string
  first_sentence_idx: number
  last_sentence_idx: number
  paragraphs: Paragraph[]
  /** 이 챕터와 한 문장이라도 겹치는 장면. 시작 문장의 순서대로 */
  scenes: Scene[]
}
