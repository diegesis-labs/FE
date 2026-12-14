// 목 API의 음악 데이터 (BE docs/API.md 4.12절). 곡, 버전, 구간은 화면을 확인하기 위한 것이며 뜻이 없다.
// 페이지 나누기를 볼 수 있게 곡을 120개 만들고, 버전이 둘인 곡, 구간이 없는 곡, 검색 제외 곡을 섞는다.
import type {
  AdminTrackDetail,
  AdminTrackListResponse,
  AdminTrackSegment,
  AdminTrackSummary,
  AdminTrackVersionDetail,
  TrackSort,
} from '@/entities/track'
import type { CandidateTrack } from '@/entities/recommendation'

type MockSegmentRange = { start_ms: number; end_ms: number }

type MockVersion = {
  version_no: number
  created_at: string
  segments: AdminTrackSegment[]
}

type MockTrack = Omit<
  AdminTrackDetail,
  'audio_url' | 'audio_url_expires_at' | 'versions' | 'storage_key'
> & { file: string; versions: MockVersion[] }

const TITLES = ['Quiet Streets', 'Grey Afternoon', 'Paper Lanterns', 'Night Ferry', 'Slow Rain']
const ARTISTS = ['Example Artist', 'Another Artist', 'Example Pianist', '봄의 악단']
const LICENSES = ['CC BY 4.0', 'CC BY-NC-SA 3.0', 'Public Domain']
const TAGS = [['calm', 'soft'], ['tense'], ['warm', 'nostalgic'], null]
const GEMS = [['peacefulness'], ['tension'], ['nostalgia'], null]

const at = (day: number, minute: number) =>
  new Date(Date.UTC(2026, 11, day, 2, minute, 7)).toISOString().replace('.000Z', 'Z')

/** 곡 길이를 30초 남짓으로 나눈 구간. 마지막 구간은 곡 끝까지 */
function segmentRanges(durationMs: number, count: number): MockSegmentRange[] {
  const size = Math.floor(durationMs / count)
  return Array.from({ length: count }, (_, i) => ({
    start_ms: i * size,
    end_ms: i === count - 1 ? durationMs : (i + 1) * size,
  }))
}

function segments(trackId: string, durationMs: number, count: number, seed: number) {
  return segmentRanges(durationMs, count).map((range, i): AdminTrackSegment => ({
    id: `${trackId}_s${String(i).padStart(2, '0')}`,
    ...range,
    valence: (seed + i) % 5 === 0 ? 0.62 : null,
    arousal: (seed + i) % 5 === 0 ? -0.18 : null,
    tags: TAGS[(seed + i) % TAGS.length] ?? null,
    gems: GEMS[(seed + i) % GEMS.length] ?? null,
    embedding_models: ['muq-mulan'],
  }))
}

function makeTrack(n: number): MockTrack {
  const id = `track_${String(1100 + n).padStart(7, '0')}`
  const title = `${TITLES[n % TITLES.length]}${n >= TITLES.length ? ` ${n}` : ''}`
  const artist = ARTISTS[n % ARTISTS.length] ?? ARTISTS[0]
  const license = LICENSES[n % LICENSES.length] ?? LICENSES[0]
  const duration = 60_000 + ((n * 37_000) % 180_000)
  const day = 1 + (n % 4)
  const created = at(day, n % 60)
  // 첫 곡은 두 번 적재했다. 버전 1에는 구간이 많고 버전 2에서 줄었다.
  const versions: MockVersion[] =
    n === 0
      ? [
          { version_no: 2, created_at: at(6, 12), segments: segments(id, duration, 5, n) },
          { version_no: 1, created_at: created, segments: segments(id, duration, 9, n + 1) },
        ]
      : [
          {
            version_no: 1,
            created_at: created,
            // 두 번째 곡은 구간이 없어 검색에 나오지 않는다.
            segments:
              n === 1 ? [] : segments(id, duration, Math.max(2, Math.round(duration / 30_000)), n),
          },
        ]
  return {
    id,
    title,
    artist,
    duration_ms: duration,
    license,
    attribution: `${title} by ${artist}, ${license}`,
    file: `${id}.wav`,
    is_excluded: n === 2,
    created_at: created,
    updated_at: versions[0]?.created_at ?? created,
    versions,
  }
}

const tracks: MockTrack[] = Array.from({ length: 120 }, (_, n) => makeTrack(n))

const current = (track: MockTrack) => track.versions[0]

function summary(track: MockTrack): AdminTrackSummary {
  return {
    id: track.id,
    title: track.title,
    artist: track.artist,
    duration_ms: track.duration_ms,
    license: track.license,
    is_excluded: track.is_excluded,
    current_version_no: current(track)?.version_no ?? 1,
    version_count: track.versions.length,
    segment_count: current(track)?.segments.length ?? 0,
    created_at: track.created_at,
    updated_at: track.updated_at,
  }
}

/** BE와 같은 규칙으로 찾고 정렬하고 자른다 (4.12절) */
export function listTracks(
  all: boolean,
  { q, sort, limit, offset }: { q: string; sort: TrackSort; limit: number; offset: number },
): AdminTrackListResponse {
  const needle = q.trim().toLowerCase()
  const found = (all ? tracks : []).filter(
    (t) =>
      needle === '' ||
      t.id.toLowerCase().startsWith(needle) ||
      t.title.toLowerCase().includes(needle) ||
      t.artist.toLowerCase().includes(needle),
  )
  const sorted = [...found].sort((a, b) =>
    sort === 'recent'
      ? b.updated_at.localeCompare(a.updated_at) || a.id.localeCompare(b.id)
      : a.id.localeCompare(b.id),
  )
  return { total_count: found.length, tracks: sorted.slice(offset, offset + limit).map(summary) }
}

export const findTrack = (trackId: string | readonly string[] | undefined) =>
  tracks.find((t) => t.id === trackId)

export const MOCK_AUDIO_PATH = '/mock-audio'

/** 곡 정보. 음원 주소는 목이 만드는 WAV이며, 요청할 때마다 만료 시각을 새로 정한다 */
export function trackDetail(track: MockTrack): AdminTrackDetail {
  const expires = new Date(Date.now() + 3_600_000).toISOString().replace(/\.\d{3}Z$/, 'Z')
  return {
    id: track.id,
    title: track.title,
    artist: track.artist,
    duration_ms: track.duration_ms,
    license: track.license,
    attribution: track.attribution,
    storage_key: `audio/${track.file}`,
    is_excluded: track.is_excluded,
    audio_url: `${MOCK_AUDIO_PATH}/${track.file}?X-Amz-Expires=3600&X-Amz-Date=${Date.now()}`,
    audio_url_expires_at: expires,
    created_at: track.created_at,
    updated_at: track.updated_at,
    versions: track.versions.map((v, i) => ({
      version_no: v.version_no,
      is_current: i === 0,
      created_at: v.created_at,
      segment_count: v.segments.length,
    })),
  }
}

export function trackVersionDetail(
  track: MockTrack,
  versionNo: string | readonly string[] | undefined,
): AdminTrackVersionDetail | undefined {
  const index = track.versions.findIndex((v) => String(v.version_no) === versionNo)
  const version = track.versions[index]
  if (!version) return undefined
  return {
    track_id: track.id,
    version_no: version.version_no,
    is_current: index === 0,
    created_at: version.created_at,
    segment_count: version.segments.length,
    embedding_models:
      version.segments.length === 0
        ? []
        : [{ name: 'muq-mulan', dim: 512, segment_count: version.segments.length }],
    segments: version.segments,
  }
}

/**
 * 위치 알림의 `embedding` 후보에 쓸 곡과 구간 (BE docs/API.md 4.7절 `track`의 형식).
 * 장면마다 같은 후보가 나오도록 seed로 곡과 구간을 정한다. 구간이 있고 검색에서 빠지지 않은 곡만 쓴다.
 */
export function segmentCandidateTracks(seed: number, count: number): CandidateTrack[] {
  const usable = tracks.filter((t) => !t.is_excluded && (current(t)?.segments.length ?? 0) > 0)
  const expires = new Date(Date.now() + 3_600_000).toISOString().replace(/\.\d{3}Z$/, 'Z')
  return Array.from({ length: count }, (_, i) => usable[(seed * 7 + i * 13) % usable.length])
    .filter((track) => track !== undefined)
    .flatMap((track, i) => {
      const ranges = current(track)?.segments ?? []
      const range = ranges[(seed + i) % ranges.length]
      if (!range) return []
      return [
        {
          id: track.id,
          title: track.title,
          artist: track.artist,
          spotify_track_id: null,
          audio_url: `${MOCK_AUDIO_PATH}/${track.file}?X-Amz-Expires=3600&X-Amz-Date=${Date.now()}`,
          audio_url_expires_at: expires,
          duration_ms: track.duration_ms,
          segment: { start_ms: range.start_ms, end_ms: range.end_ms },
          license: track.license,
          attribution: track.attribution,
          liked: false,
          disliked: false,
        },
      ]
    })
}

const SAMPLE_RATE = 8000
const wavCache = new Map<string, ArrayBuffer>()
const PITCHES = [262, 330, 392, 523, 440, 349]

/**
 * 곡 길이만큼의 조용한 WAV(8kHz, 8bit, 모노). 최신 버전의 구간마다 음 높이를 바꿔서,
 * 구간 듣기가 구간의 시작에서 시작해 끝에서 멈추는지 귀로 확인할 수 있게 한다.
 */
export function trackWav(file: string | readonly string[] | undefined): ArrayBuffer | undefined {
  const track = tracks.find((t) => t.file === file)
  if (!track) return undefined
  // 브라우저는 한 음원을 Range로 여러 번 나눠 받으므로 한 번 만든 것을 다시 쓴다.
  const cached = wavCache.get(track.file)
  if (cached) return cached
  const ranges = current(track)?.segments ?? []
  const samples = Math.floor((track.duration_ms / 1000) * SAMPLE_RATE)
  const buffer = new ArrayBuffer(44 + samples)
  const view = new DataView(buffer)
  const text = (offset: number, value: string) =>
    [...value].forEach((c, i) => view.setUint8(offset + i, c.charCodeAt(0)))
  text(0, 'RIFF')
  view.setUint32(4, 36 + samples, true)
  text(8, 'WAVE')
  text(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true) // PCM
  view.setUint16(22, 1, true) // 모노
  view.setUint32(24, SAMPLE_RATE, true)
  view.setUint32(28, SAMPLE_RATE, true)
  view.setUint16(32, 1, true)
  view.setUint16(34, 8, true)
  text(36, 'data')
  view.setUint32(40, samples, true)
  for (let i = 0; i < samples; i++) {
    const ms = (i / SAMPLE_RATE) * 1000
    const index = ranges.findIndex((r) => ms >= r.start_ms && ms < r.end_ms)
    const pitch = index === -1 ? 0 : (PITCHES[index % PITCHES.length] ?? 0)
    view.setUint8(44 + i, 128 + Math.round(12 * Math.sin((2 * Math.PI * pitch * i) / SAMPLE_RATE)))
  }
  wavCache.set(track.file, buffer)
  return buffer
}
