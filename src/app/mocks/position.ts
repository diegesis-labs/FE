// 목의 위치 알림 (BE docs/API.md 4.7절, ARCHITECTURE.md 3절 "책을 읽는 동안의 흐름").
// 장면은 관리자 조회와 같은 `scenesOf`(최신 버전)를 쓰고, 장면 고르기와 keep/play 판단을 BE와 같게 한다.
import type { Scene } from '@/entities/book'
import type { Candidate, PositionResponse } from '@/entities/recommendation'

import { chapterRange, currentVersion, type MockBook, overlaps, scenesOf } from './books'
import { segmentCandidateTracks } from './tracks'

/** 장면마다 내주는 `embedding` 후보 수 (BE 설정값 k) */
const EMBEDDING_COUNT = 3

/** 지정 곡의 Spotify 트랙 ID. 형태만 맞춘 값이며 실제 곡이 아니다 */
const MOCK_SPOTIFY_IDS = ['0aB1cD2eF3gH4iJ5kL6mN7', '7nM6lK5jI4hG3fE2dC1bA0']

/** 선곡 기록: recommendation_id → 장면 ID와 후보. 새로고침하면 사라진다(재생 중인 곡도 함께 사라진다) */
const recommendations = new Map<string, { sceneId: string; candidate: Candidate }>()

/** 좋아요와 싫어요의 상태 (4.8절의 `likes`, `dislikes`). 좋아요는 곡, 싫어요는 구간에 단다. 지정 곡은 둘 다 Spotify 곡 */
const likes = new Set<string>()
const dislikes = new Set<string>()

const likeTarget = ({ track }: Candidate) =>
  track.spotify_track_id ? `spotify:${track.spotify_track_id}` : `track:${track.id}`
const dislikeTarget = ({ track }: Candidate) =>
  track.spotify_track_id
    ? `spotify:${track.spotify_track_id}`
    : `segment:${track.id}:${track.segment?.start_ms}:${track.segment?.end_ms}`

/** 응답을 만드는 순간의 좋아요·싫어요 상태를 담는다 */
const withReactions = (candidate: Candidate): Candidate => ({
  ...candidate,
  track: {
    ...candidate.track,
    liked: likes.has(likeTarget(candidate)),
    disliked: dislikes.has(dislikeTarget(candidate)),
  },
})

const EVENT_TYPES = ['started', 'completed', 'liked', 'unliked', 'disliked', 'undisliked']

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type PositionBody = {
  chapter_no: number
  first_sentence_idx: number
  last_sentence_idx: number
  current_recommendation_id: string | null
}

export type MockResult<T> = { status: 200; body: T } | { status: 400 } | { status: 404 }

const isInt = (value: unknown): value is number => Number.isInteger(value)

function parsePositionBody(body: unknown): PositionBody | undefined {
  if (typeof body !== 'object' || body === null) return undefined
  const b = body as Record<string, unknown>
  const id = b.current_recommendation_id
  if (!isInt(b.chapter_no) || !isInt(b.first_sentence_idx) || !isInt(b.last_sentence_idx)) {
    return undefined
  }
  if (id !== null && (typeof id !== 'string' || !UUID.test(id))) return undefined
  return {
    chapter_no: b.chapter_no,
    first_sentence_idx: b.first_sentence_idx,
    last_sentence_idx: b.last_sentence_idx,
    current_recommendation_id: id,
  }
}

/**
 * 범위와 겹치는 장면 하나 (ARCHITECTURE.md 3절 3번).
 * 1) 언급된 곡이 있는 장면 → 2) 범위에서 문장을 가장 많이 차지한 장면 → 3) 먼저 나온 장면
 */
function pickScene(scenes: Scene[], first: number, last: number): Scene | undefined {
  const overlapping = scenes.filter((s) => overlaps(s, first, last))
  const mentioned = overlapping.filter((s) => s.mentioned_tracks.length > 0)
  const pool = mentioned.length > 0 ? mentioned : overlapping
  const covered = (s: Scene) =>
    Math.min(s.end_sentence_idx, last) - Math.max(s.start_sentence_idx, first) + 1
  return pool.reduce<Scene | undefined>(
    (best, s) => (best === undefined || covered(s) > covered(best) ? s : best),
    undefined,
  )
}

function candidatesFor(scene: Scene, seed: number): Candidate[] {
  const designated: Candidate[] = scene.mentioned_tracks.flatMap((track, i) => {
    const spotifyId = MOCK_SPOTIFY_IDS[i]
    if (!spotifyId) return []
    return [
      {
        recommendation_id: crypto.randomUUID(),
        selection_reason: 'designated',
        track: {
          id: null,
          title: track.title,
          artist: track.artist,
          spotify_track_id: spotifyId,
          audio_url: null,
          audio_url_expires_at: null,
          duration_ms: null,
          segment: null,
          license: null,
          attribution: null,
          liked: false,
          disliked: false,
        },
      },
    ]
  })
  const embedding: Candidate[] = segmentCandidateTracks(seed, EMBEDDING_COUNT).map((track) => ({
    recommendation_id: crypto.randomUUID(),
    selection_reason: 'embedding',
    track,
  }))
  return [...designated, ...embedding].map(withReactions)
}

/** `POST /api/books/{id}/position`. `empty`면 play일 때 빈 후보 목록을 준다 (시나리오 `position-empty`) */
export function notifyPosition(
  book: MockBook,
  body: unknown,
  empty: boolean,
): MockResult<PositionResponse> {
  const request = parsePositionBody(body)
  if (!request) return { status: 400 }
  const range = chapterRange(book, request.chapter_no)
  if (!range) return { status: 404 }
  const { first_sentence_idx: first, last_sentence_idx: last } = request
  if (first < range.first || last > range.last || first > last) return { status: 400 }

  const scenes = scenesOf(book, currentVersion(book).version_no)
  const scene = pickScene(scenes, first, last)
  if (!scene) return { status: 200, body: { action: 'keep' } }

  const playingScene = request.current_recommendation_id
    ? recommendations.get(request.current_recommendation_id)?.sceneId
    : undefined
  if (playingScene === scene.id) return { status: 200, body: { action: 'keep' } }

  const candidates = empty ? [] : candidatesFor(scene, scenes.indexOf(scene))
  for (const c of candidates) {
    recommendations.set(c.recommendation_id, { sceneId: scene.id, candidate: c })
  }
  return { status: 200, body: { action: 'play', candidates } }
}

/** `POST /api/recommendations/{id}/events` (4.8절). 좋아요·싫어요 상태를 바꾸고 204 */
export function recordEvent(id: string, body: unknown): { status: 204 | 400 | 404 } {
  if (!UUID.test(id)) return { status: 400 }
  if (typeof body !== 'object' || body === null) return { status: 400 }
  const { type, position_ms: position } = body as Record<string, unknown>
  if (typeof type !== 'string' || !EVENT_TYPES.includes(type)) return { status: 400 }
  if (!isInt(position) || position < 0) return { status: 400 }
  const record = recommendations.get(id)
  if (!record) return { status: 404 }
  const like = likeTarget(record.candidate)
  const dislike = dislikeTarget(record.candidate)
  if (type === 'liked') likes.add(like)
  if (type === 'unliked') likes.delete(like)
  if (type === 'disliked') dislikes.add(dislike)
  if (type === 'undisliked') dislikes.delete(dislike)
  return { status: 204 }
}

/** `PUT /api/books/{id}/last-position`의 검증. 통과하면 저장할 값을 준다 */
export function parseLastPosition(
  book: MockBook,
  body: unknown,
): MockResult<{ chapter_no: number; first_sentence_idx: number }> {
  if (typeof body !== 'object' || body === null) return { status: 400 }
  const { chapter_no, first_sentence_idx } = body as Record<string, unknown>
  if (!isInt(chapter_no) || !isInt(first_sentence_idx)) return { status: 400 }
  const range = chapterRange(book, chapter_no)
  if (!range) return { status: 404 }
  if (first_sentence_idx < range.first || first_sentence_idx > range.last) return { status: 400 }
  return { status: 200, body: { chapter_no, first_sentence_idx } }
}
