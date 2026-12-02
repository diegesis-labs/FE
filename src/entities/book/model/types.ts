// BE docs/API.md 4.5, 4.6절 응답 형식 (BE#21 a9f0570). BE가 OpenAPI 문서를 제공하면 자동 생성 타입으로 바꾼다.
// 그래서 필드 이름은 BE 형식(snake_case) 그대로 둔다.

export type BookSummary = {
  id: string
  title: string
  /** 묶음에 저자를 적지 않았으면 null */
  author: string | null
  language: string
  chapter_count: number
}

export type BookListResponse = {
  books: BookSummary[]
}

export type ChapterMeta = {
  chapter_no: number
  title: string
  /** 이 챕터의 첫 문장 번호. 문장 번호는 책 전체에서 0부터 이어진다 */
  first_sentence_idx: number
  last_sentence_idx: number
}

export type ReadingPosition = {
  chapter_no: number
  first_sentence_idx: number
}

export type BookDetail = {
  id: string
  title: string
  /** 묶음에 저자를 적지 않았으면 null */
  author: string | null
  language: string
  /** 응답한 버전(언제나 최신)의 번호. 같은 책이 다시 적재되면 커진다 */
  version_no: number
  chapters: ChapterMeta[]
  /** 마지막으로 읽은 위치. 처음 읽는 책이면 null */
  last_position: ReadingPosition | null
}

export type Sentence = {
  idx: number
  text: string
}

export type Paragraph = {
  paragraph_idx: number
  sentences: Sentence[]
}

export type Chapter = {
  book_id: string
  /** 이 본문이 속한 버전의 번호. 책 정보의 version_no와 다르면 읽는 도중 다시 적재된 것이다 */
  version_no: number
  chapter_no: number
  title: string
  paragraphs: Paragraph[]
}
