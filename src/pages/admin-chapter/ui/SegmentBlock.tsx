import { useId } from 'react'

import type { Scene } from '@/entities/book'

import type { ParagraphPart, Segment } from '../lib/group-by-scene'

type Range = { first: number; last: number }

/** 문장 범위. 한 문장이면 번호 하나만 쓴다 (`문장 0–0`이 아니라 `문장 0`) */
const sentenceRange = (first: number, last: number) =>
  first === last ? `문장 ${first}` : `문장 ${first}–${last}`

/** 덩어리 하나. 장면이면 머리에 저장된 값을, 장면 밖이면 범위만 보여 준다 */
export function SegmentBlock({ segment, chapter }: { segment: Segment; chapter: Range }) {
  // 장면 ID는 BE가 받은 아무 문자열(공백 포함)이라 DOM id로 쓰지 않는다.
  const headingId = useId()
  if (segment.kind === 'outside') {
    return (
      <section
        className="space-y-3 bg-muted p-4"
        aria-label={`장면 밖, ${sentenceRange(segment.first, segment.last)}`}
      >
        <p className="text-xs font-medium text-muted-foreground">
          장면 밖 · {sentenceRange(segment.first, segment.last)}
        </p>
        <Parts parts={segment.parts} />
      </section>
    )
  }

  const { scene } = segment
  return (
    <section className="space-y-4 border-s-2 border-brand-ink ps-4" aria-labelledby={headingId}>
      <SceneHeader scene={scene} chapter={chapter} headingId={headingId} />
      <Parts parts={segment.parts} />
    </section>
  )
}

function SceneHeader({
  scene,
  chapter,
  headingId,
}: {
  scene: Scene
  chapter: Range
  headingId: string
}) {
  const fromPrev = scene.start_sentence_idx < chapter.first
  const toNext = scene.end_sentence_idx > chapter.last

  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <h2 id={headingId} className="font-medium wrap-anywhere">
          장면 {scene.id}
        </h2>
        <p className="text-xs text-muted-foreground tabular-nums">
          {sentenceRange(scene.start_sentence_idx, scene.end_sentence_idx)}
          {fromPrev && ' · 이전 챕터에서 이어짐'}
          {toNext && ' · 다음 챕터로 이어짐'}
        </p>
      </div>
      <p className="font-typewriter text-sm">{scene.caption}</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-muted-foreground">valence · arousal</dt>
        <dd>
          {scene.valence === null && scene.arousal === null ? (
            <None />
          ) : (
            `${scene.valence ?? '없음'} · ${scene.arousal ?? '없음'}`
          )}
        </dd>
        <dt className="text-muted-foreground">tags</dt>
        <dd className="wrap-anywhere">{scene.tags ? scene.tags.join(', ') : <None />}</dd>
        <dt className="text-muted-foreground">gems</dt>
        <dd className="wrap-anywhere">{scene.gems ? scene.gems.join(', ') : <None />}</dd>
        <dt className="text-muted-foreground">언급된 곡</dt>
        <dd>
          {scene.mentioned_tracks.length === 0 ? (
            <None />
          ) : (
            <ul>
              {scene.mentioned_tracks.map((track, i) => (
                <li key={`${i}:${track.title}`} className="wrap-anywhere">
                  {track.artist ? `${track.title} — ${track.artist}` : track.title}
                </li>
              ))}
            </ul>
          )}
        </dd>
        <dt className="text-muted-foreground">벡터</dt>
        <dd className="wrap-anywhere">
          {scene.embedding_models.length > 0 ? (
            scene.embedding_models.join(', ')
          ) : (
            <span className="font-medium text-destructive">없음</span>
          )}
        </dd>
      </dl>
    </div>
  )
}

function None() {
  return <span className="text-muted-foreground">없음</span>
}

/** 문장마다 앞에 문장 번호를 붙인다. 장면의 범위를 본문과 맞춰 보려면 번호가 보여야 한다 */
function Parts({ parts }: { parts: ParagraphPart[] }) {
  return (
    <div className="max-w-165 space-y-3 leading-relaxed">
      {parts.map((part) => (
        <p key={`${part.paragraphIdx}:${part.sentences[0]?.idx}`}>
          {part.sentences.map((sentence) => (
            <span key={sentence.idx}>
              <span className="me-1 text-xs text-muted-foreground tabular-nums">
                {sentence.idx}
              </span>
              {sentence.text}{' '}
            </span>
          ))}
        </p>
      ))}
    </div>
  )
}
