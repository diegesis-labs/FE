import type { AdminChapter, Scene, Sentence } from '@/entities/book'

/** 한 문단 가운데 한 덩어리에 들어간 문장들. 장면이 문단 중간에서 바뀌면 문단 하나가 두 조각이 된다 */
export type ParagraphPart = {
  paragraphIdx: number
  sentences: Sentence[]
}

export type Segment =
  | { kind: 'scene'; scene: Scene; parts: ParagraphPart[] }
  | { kind: 'outside'; first: number; last: number; parts: ParagraphPart[] }

/**
 * 챕터의 문장을 순서대로 훑어, 같은 장면에 속한 연속된 문장을 한 덩어리로 묶는다.
 * 어느 장면에도 속하지 않은 연속된 문장은 "장면 밖" 덩어리가 된다. 장면끼리는 겹치지 않는다 (BE AI_CONTRACT 5절).
 * 덩어리 안에서는 문단 구분을 지킨다.
 */
export function groupByScene(chapter: Pick<AdminChapter, 'paragraphs' | 'scenes'>): Segment[] {
  const scenes = [...chapter.scenes].sort((a, b) => a.start_sentence_idx - b.start_sentence_idx)
  const sceneOf = (idx: number) =>
    scenes.find((s) => s.start_sentence_idx <= idx && idx <= s.end_sentence_idx)

  const segments: Segment[] = []
  for (const paragraph of chapter.paragraphs) {
    for (const sentence of paragraph.sentences) {
      const scene = sceneOf(sentence.idx)
      let segment = segments.at(-1)
      const sameSegment =
        segment !== undefined &&
        (scene
          ? segment.kind === 'scene' && segment.scene.id === scene.id
          : segment.kind === 'outside')
      if (!segment || !sameSegment) {
        segment = scene
          ? { kind: 'scene', scene, parts: [] }
          : { kind: 'outside', first: sentence.idx, last: sentence.idx, parts: [] }
        segments.push(segment)
      }
      if (segment.kind === 'outside') segment.last = sentence.idx

      const part = segment.parts.at(-1)
      if (part?.paragraphIdx === paragraph.paragraph_idx) part.sentences.push(sentence)
      else segment.parts.push({ paragraphIdx: paragraph.paragraph_idx, sentences: [sentence] })
    }
  }
  return segments
}
