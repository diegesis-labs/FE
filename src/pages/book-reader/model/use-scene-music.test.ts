import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import { createElement, type ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { Candidate, PositionRequest, PositionResponse } from '@/entities/recommendation'
import type { SegmentTarget } from '@/shared/lib/audio'
import type { useSpotifyPlayer } from '@/shared/lib/spotify'

import { type SceneView, useSceneMusic } from './use-scene-music'

// 오디오는 대역으로 두고, 훅이 넘긴 대상과 콜백을 잡는다.
type AudioHandlers = {
  onStarted: (positionMs: number) => void
  onEnded: (positionMs?: number) => void
  onError: () => void
  onBlocked: () => void
}
const audio = vi.hoisted(() => ({
  target: null as SegmentTarget | null,
  handlers: null as AudioHandlers | null,
  play: vi.fn(),
  unlock: vi.fn(),
  position: vi.fn<() => number | null>(() => null),
}))
vi.mock('@/shared/lib/audio', () => ({
  useSegmentAudio: (target: SegmentTarget | null, handlers: AudioHandlers) => {
    audio.target = target
    audio.handlers = handlers
    return { play: audio.play, unlock: audio.unlock, position: audio.position }
  },
}))

// Spotify 재생기도 대역으로 두고, 훅이 넘긴 옵션(켜짐, 대상, 콜백)을 잡는다.
type SpotifyOptions = Parameters<typeof useSpotifyPlayer>[0]
const spotify = vi.hoisted(() => ({
  options: null as SpotifyOptions | null,
  activate: vi.fn(),
  position: vi.fn<() => Promise<number | null>>(() => Promise.resolve(null)),
}))
vi.mock('@/shared/lib/spotify', () => ({
  useSpotifyPlayer: (options: SpotifyOptions) => {
    spotify.options = options
    return { ready: true, activate: spotify.activate, position: spotify.position }
  },
}))
const player = () => {
  if (!spotify.options) throw new Error('Spotify 재생기를 부르지 않았다')
  return spotify.options
}

const LATER = '2099-01-01T00:00:00Z'

function embedding(id: string, expiresAt = LATER): Candidate {
  return {
    recommendation_id: id,
    selection_reason: 'embedding',
    track: {
      id: `track-${id}`,
      title: `곡 ${id}`,
      artist: '아티스트',
      spotify_track_id: null,
      audio_url: `https://example.com/${id}.mp3`,
      audio_url_expires_at: expiresAt,
      duration_ms: 180000,
      segment: { start_ms: 10000, end_ms: 40000 },
      license: 'CC-BY-4.0',
      attribution: `곡 ${id} by 아티스트, CC BY 4.0`,
      liked: false,
      disliked: false,
    },
  }
}

/** Spotify 곡 ID가 정해진 지정 곡 후보 */
function designated(id: string, spotifyTrackId = `sp-${id}`): Candidate {
  return {
    recommendation_id: id,
    selection_reason: 'designated',
    track: {
      id: null,
      title: `지정 곡 ${id}`,
      artist: '가수',
      spotify_track_id: spotifyTrackId,
      audio_url: null,
      audio_url_expires_at: null,
      duration_ms: null,
      segment: null,
      license: null,
      attribution: null,
      liked: false,
      disliked: false,
    },
  }
}

/** Spotify를 연결했는지. `POST /api/spotify/token`이 200이면 연결, 404면 연결 안 함 */
let spotifyConnected = false

/**
 * 가짜 BE: 장면 하나가 챕터 전체를 덮는다.
 * 재생 중인 곡이 있으면 keep, 없으면 그 범위의 첫 문장 번호로 이름 붙인 후보 하나(`e<first>`)를 play.
 */
let respond: (body: PositionRequest) => PositionResponse
/** 응답을 붙잡아 두는 모드. 붙잡은 요청은 `release(i)`로 보낸다 */
let hold = false
let held: { body: PositionRequest; resolve: () => void }[] = []
let calls: PositionRequest[] = []
/** 반응 기록 요청 (BE API.md 4.8절): [선곡 ID, 종류, 위치] */
let events: [string, string, number][] = []
let eventStatus = 204

beforeEach(() => {
  calls = []
  events = []
  eventStatus = 204
  audio.position.mockReset().mockReturnValue(null)
  spotify.position.mockReset().mockResolvedValue(null)
  held = []
  hold = false
  audio.target = null
  audio.handlers = null
  spotify.options = null
  spotify.activate.mockClear()
  audio.unlock.mockClear()
  spotifyConnected = false
  respond = (body) =>
    body.current_recommendation_id
      ? { action: 'keep' }
      : { action: 'play', candidates: [embedding(`e${body.first_sentence_idx}`)] }
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>((url, init) => {
      if (String(url).endsWith('/spotify/token')) {
        return Promise.resolve(
          spotifyConnected
            ? new Response(
                JSON.stringify({ access_token: 'token-1', expires_at: '2099-01-01T00:00:00Z' }),
                { headers: { 'Content-Type': 'application/json' } },
              )
            : new Response(
                JSON.stringify({ code: 'SPOTIFY_NOT_CONNECTED', message: '연결하지 않았습니다.' }),
                { status: 404, headers: { 'Content-Type': 'application/json' } },
              ),
        )
      }
      const eventPath = /\/recommendations\/([^/]+)\/events$/.exec(String(url))
      if (eventPath) {
        const event = JSON.parse(String(init?.body)) as { type: string; position_ms: number }
        events.push([decodeURIComponent(eventPath[1] ?? ''), event.type, event.position_ms])
        return Promise.resolve(new Response(null, { status: eventStatus }))
      }
      const body = JSON.parse(String(init?.body)) as PositionRequest
      calls.push(body)
      const response = () =>
        new Response(JSON.stringify(respond(body)), {
          headers: { 'Content-Type': 'application/json' },
        })
      if (!hold) return Promise.resolve(response())
      return new Promise<Response>((resolve) => {
        held.push({ body, resolve: () => resolve(response()) })
      })
    }),
  )
})

const view = (first: number, last: number, next: [number, number] | null): SceneView => ({
  chapterNo: 1,
  range: { first, last },
  next: next ? { first: next[0], last: next[1] } : null,
})
const V0 = view(0, 4, [5, 9])
const V1 = view(5, 9, [10, 14])
const V2 = view(10, 14, null)

/** 보낸 요청을 [첫 문장, 마지막 문장, 보낸 ID]로 */
const sent = () =>
  calls.map((c) => [c.first_sentence_idx, c.last_sentence_idx, c.current_recommendation_id])

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client }, children)
  const hook = renderHook(({ open }: { open: boolean }) => useSceneMusic('book-1', open), {
    initialProps: { open: false },
    wrapper,
  })
  const playingId = () => {
    const music = hook.result.current.music
    return music.status === 'idle' ? null : music.candidate.recommendation_id
  }
  /** 응답과 그 뒤의 미리 받기까지 흘려보낸다 */
  const settle = (count: number) => vi.waitFor(() => expect(calls).toHaveLength(count))
  return { ...hook, playingId, settle }
}

/** 책을 열고(첫 측정) 도착 응답과 다음 화면 미리 받기까지 끝낸다 */
async function opened(at: SceneView = V0) {
  const s = setup()
  act(() => s.result.current.measured(at))
  await s.settle(2)
  await vi.waitFor(() => expect(s.playingId()).not.toBeNull())
  return s
}

describe('useSceneMusic', () => {
  it('책을 열면 지금 화면으로 보내 응답대로 재생하고, 이어서 다음 화면을 그 ID로 미리 받는다', async () => {
    const { playingId, result } = await opened()

    expect(sent()).toEqual([
      [0, 4, null],
      [5, 9, 'e0'],
    ])
    expect(playingId()).toBe('e0')
    expect(result.current.music.status).toBe('playing')
    expect(audio.target).toMatchObject({ src: 'https://example.com/e0.mp3', playing: true })
  })

  it('다음 쪽으로 넘기면 미리 받은 응답을 쓰고, 넘긴 뒤의 다음 화면만 미리 받는다', async () => {
    const { result, settle, playingId } = await opened()

    act(() => result.current.arrive(V1))
    await settle(3)

    // 도착 화면(5~9) 요청은 다시 나가지 않는다.
    expect(sent()).toEqual([
      [0, 4, null],
      [5, 9, 'e0'],
      [10, 14, 'e0'],
    ])
    expect(playingId()).toBe('e0')
  })

  it('이전 쪽으로 넘기면(미리 받은 범위가 아니면) 도착한 화면으로 보낸다', async () => {
    const { result, settle } = await opened(V1)

    act(() => result.current.arrive(V0))
    await settle(4)

    expect(sent()).toEqual([
      [5, 9, null],
      [10, 14, 'e5'],
      [0, 4, 'e5'],
      [5, 9, 'e5'],
    ])
  })

  it('A의 순간이 아니면 요청이 나가지 않는다 (일시정지, 다시 그리기, 같은 쪽 표를 다시 잼)', async () => {
    const { result, rerender } = await opened()

    act(() => result.current.toggle())
    expect(result.current.music.status).toBe('paused')
    rerender({ open: false })
    act(() => result.current.measured(V0))
    await act(() => Promise.resolve())

    expect(calls).toHaveLength(2)
  })

  it('보기 설정 창이 열린 동안 쪽 표를 다시 재도 보내지 않고, 닫으면 다음 화면을 한 번 미리 받는다. 곡은 그대로', async () => {
    const { result, rerender, settle, playingId } = await opened()

    rerender({ open: true })
    act(() => result.current.measured(view(0, 3, [4, 7])))
    act(() => result.current.measured(view(0, 2, [3, 5])))
    await act(() => Promise.resolve())
    expect(calls).toHaveLength(2)

    rerender({ open: false })
    act(() => result.current.settingsClosed())
    await settle(3)

    expect(sent()[2]).toEqual([3, 5, 'e0'])
    expect(playingId()).toBe('e0')
  })

  it('창이 닫힌 채 같은 챕터의 쪽 표를 다시 재면 다음 화면을 다시 미리 받고, 범위가 같으면 보내지 않는다', async () => {
    const { result, settle } = await opened()

    act(() => result.current.measured(view(0, 3, [4, 7])))
    await settle(3)
    expect(sent()[2]).toEqual([4, 7, 'e0'])

    act(() => result.current.measured(view(0, 3, [4, 7])))
    act(() => result.current.settingsClosed())
    await act(() => Promise.resolve())
    expect(calls).toHaveLength(3)
  })

  it('구간이 끝나면 곡을 멈추고, 받아 둔 응답을 버리고 다음 화면을 null로 다시 미리 받는다', async () => {
    const { result, settle } = await opened()

    act(() => audio.handlers?.onEnded())
    expect(result.current.music.status).toBe('idle')
    expect(audio.target).toBeNull()
    await settle(3)
    expect(sent()[2]).toEqual([5, 9, null])

    // 다음 쪽으로 넘기면 null로 받아 둔 응답(play)을 쓴다.
    act(() => result.current.arrive(V1))
    await settle(4)
    expect(result.current.music.status).toBe('playing')
    expect(sent()[3]).toEqual([10, 14, 'e5'])
  })

  it('넘긴 뒤 응답이 오기 전에 또 넘기면 앞 응답은 적용하지 않는다', async () => {
    hold = true
    const { result, playingId } = setup()

    act(() => result.current.measured(V0)) // 도착 0~4
    act(() => result.current.arrive(V1)) // 도착 5~9 (미리 받은 것이 없음)
    await vi.waitFor(() => expect(held).toHaveLength(2))

    held[1]?.resolve()
    await vi.waitFor(() => expect(playingId()).toBe('e5'))
    held[0]?.resolve()
    await act(() => Promise.resolve())
    await act(() => Promise.resolve())

    expect(playingId()).toBe('e5')
  })

  it('일시정지한 곡의 주소가 만료된 뒤 다시 재생하면 지금 화면을 null로 보낸다', async () => {
    respond = (body) =>
      body.current_recommendation_id
        ? { action: 'keep' }
        : {
            action: 'play',
            candidates: [
              embedding(`e${body.first_sentence_idx}-${calls.length}`, '2000-01-01T00:00:00Z'),
            ],
          }
    const s = setup()
    act(() => s.result.current.measured(V0))
    await vi.waitFor(() => expect(s.result.current.music.status).toBe('playing'))
    await s.settle(2)
    act(() => s.result.current.toggle()) // 일시정지

    act(() => s.result.current.toggle()) // 다시 재생: 주소가 만료됨
    await s.settle(3)

    expect(sent()[2]).toEqual([0, 4, null])
    await vi.waitFor(() => expect(s.playingId()).toBe('e0-3'))
  })

  it('자동 재생이 막히면 막힘이 되고, 음악 켜기를 누르면 그 자리에서 재생한다', async () => {
    const { result } = await opened()

    act(() => audio.handlers?.onBlocked())
    expect(result.current.music.status).toBe('blocked')
    expect(audio.target).toMatchObject({ playing: false })

    act(() => result.current.enable())
    expect(audio.play).toHaveBeenCalledTimes(1)
    expect(result.current.music.status).toBe('playing')
  })

  it('리더를 떠난 뒤 도착 응답이 오면 적용하지 않고, 다음 화면도 미리 받지 않는다', async () => {
    hold = true
    const { result, unmount } = setup()

    act(() => result.current.measured(V0)) // 도착 0~4
    await vi.waitFor(() => expect(held).toHaveLength(1))
    unmount()
    held[0]?.resolve()
    for (let i = 0; i < 10; i++) await act(() => Promise.resolve())

    expect(sent()).toEqual([[0, 4, null]])
    expect(audio.target).toBeNull()
  })

  it('챕터 끝 화면이면 다음 화면을 미리 받지 않는다', async () => {
    const s = setup()
    act(() => s.result.current.measured(V2))
    await vi.waitFor(() => expect(s.playingId()).toBe('e10'))
    await act(() => Promise.resolve())

    expect(sent()).toEqual([[10, 14, null]])
  })
})

describe('useSceneMusic — Spotify 지정 곡 (Phase 34)', () => {
  /** 곡이 없으면 지정 곡 d<첫 문장>과 우리 음원 e<첫 문장>을 play, 있으면 keep */
  beforeEach(() => {
    respond = (body) =>
      body.current_recommendation_id
        ? { action: 'keep' }
        : {
            action: 'play',
            candidates: [
              designated(`d${body.first_sentence_idx}`),
              embedding(`e${body.first_sentence_idx}`),
            ],
          }
  })

  it('연결하지 않았으면 재생기를 켜지 않고 지정 곡을 건너뛰어 우리 음원을 재생한다', async () => {
    const { playingId } = await opened()

    expect(playingId()).toBe('e0')
    expect(player().enabled).toBe(false)
    expect(player().target).toBeNull()
  })

  it('연결했으면 지정 곡을 Spotify로 재생하고, 그동안 우리 음원 대상은 없다', async () => {
    spotifyConnected = true
    const { playingId, result } = await opened()

    expect(playingId()).toBe('d0')
    expect(result.current.music.status).toBe('playing')
    expect(player().enabled).toBe(true)
    expect(player().target).toEqual({ trackId: 'sp-d0', playing: true })
    expect(audio.target).toBeNull()
    expect(sent()).toEqual([
      [0, 4, null],
      [5, 9, 'd0'],
    ])
    await expect(player().getToken()).resolves.toBe('token-1')
  })

  it('지정 곡이 끝나면 소리를 끄되 ID는 남겨, 다시 미리 받지 않고 넘겨도 같은 ID로 보낸다 (D-73)', async () => {
    spotifyConnected = true
    const { result, settle, playingId } = await opened()

    act(() => player().onEnded(null))
    expect(result.current.music.status).toBe('finished')
    expect(player().target).toBeNull()
    await act(() => Promise.resolve())
    expect(calls).toHaveLength(2)

    act(() => result.current.arrive(V1))
    await settle(3)

    expect(sent()).toEqual([
      [0, 4, null],
      [5, 9, 'd0'],
      [10, 14, 'd0'],
    ])
    expect(playingId()).toBe('d0')
    expect(result.current.music.status).toBe('finished')
  })

  it('지정 곡을 재생할 수 없으면 우리 음원으로 넘어가고, 다음 화면을 그 ID로 다시 미리 받는다', async () => {
    spotifyConnected = true
    const { settle, playingId } = await opened()

    act(() => player().onUnavailable())
    await settle(3)

    expect(playingId()).toBe('e0')
    expect(player().target).toBeNull()
    expect(audio.target).toMatchObject({ src: 'https://example.com/e0.mp3', playing: true })
    expect(sent()[2]).toEqual([5, 9, 'e0'])
  })

  it('Spotify를 쓸 수 없게 되면(Premium 아님 등) 재생기를 끄고 우리 음원으로 넘어간다', async () => {
    spotifyConnected = true
    const { playingId } = await opened()

    act(() => player().onUnusable())

    expect(playingId()).toBe('e0')
    expect(player().enabled).toBe(false)
    expect(audio.target).toMatchObject({ playing: true })
  })

  it('도착 응답을 기다리는 사이 Spotify를 쓸 수 없게 되면, 그 응답에서 지정 곡을 고르지 않는다', async () => {
    spotifyConnected = true
    hold = true
    const { result, playingId } = setup()

    act(() => result.current.measured(V0))
    await vi.waitFor(() => expect(held).toHaveLength(1))
    await vi.waitFor(() => expect(player().enabled).toBe(true))
    act(() => player().onUnusable())
    held[0]?.resolve()

    await vi.waitFor(() => expect(playingId()).toBe('e0'))
    expect(player().target).toBeNull()
  })

  it('우리 음원을 재생하는 중에 온 Spotify 재생 오류는 무시한다', async () => {
    const { playingId } = await opened()

    act(() => player().onUnavailable())

    expect(playingId()).toBe('e0')
  })

  it('지정 곡의 자동 재생이 막히면 막힘이 되고, 음악 켜기는 Spotify 재생기를 깨운 뒤 재생한다', async () => {
    spotifyConnected = true
    const { result } = await opened()

    act(() => player().onBlocked())
    expect(result.current.music.status).toBe('blocked')
    expect(player().target).toEqual({ trackId: 'sp-d0', playing: false })

    act(() => result.current.enable())
    expect(spotify.activate).toHaveBeenCalledTimes(1)
    expect(audio.play).not.toHaveBeenCalled()
    expect(result.current.music.status).toBe('playing')
  })

  it('activate는 Spotify 재생기와 우리 오디오를 깨운다 (넘김 처리기에서 부른다)', async () => {
    const { result } = await opened()

    act(() => result.current.activate())

    expect(spotify.activate).toHaveBeenCalledTimes(1)
    expect(audio.unlock).toHaveBeenCalledTimes(1)
  })
})

describe('useSceneMusic — 반응 기록 (Phase 38)', () => {
  beforeEach(() => {
    vi.spyOn(Math, 'random').mockReturnValue(0)
  })

  /** 곡이 없으면 우리 음원 두 개(a<첫 문장>, b<첫 문장>)를 play, 있으면 keep */
  const twoSegments = (overrides: Partial<Candidate['track']> = {}) => {
    respond = (body) =>
      body.current_recommendation_id
        ? { action: 'keep' }
        : {
            action: 'play',
            candidates: [
              {
                ...embedding(`a${body.first_sentence_idx}`),
                track: { ...embedding(`a${body.first_sentence_idx}`).track, ...overrides },
              },
              embedding(`b${body.first_sentence_idx}`),
            ],
          }
  }

  it('우리 음원이 처음 소리를 내면 started를 그 위치로 한 번 보낸다', async () => {
    await opened()

    act(() => audio.handlers?.onStarted(10000))
    act(() => audio.handlers?.onStarted(10000))

    await vi.waitFor(() => expect(events).toEqual([['e0', 'started', 10000]]))
  })

  it('구간 끝에 닿으면 completed를 그 위치로 보낸다', async () => {
    await opened()

    act(() => audio.handlers?.onEnded(40000))

    await vi.waitFor(() => expect(events).toEqual([['e0', 'completed', 40000]]))
  })

  it('지정 곡의 재생이 시작되면 started(0)를, 끝나면 곡 길이로 completed를 보낸다', async () => {
    spotifyConnected = true
    respond = (body) =>
      body.current_recommendation_id
        ? { action: 'keep' }
        : { action: 'play', candidates: [designated(`d${body.first_sentence_idx}`)] }
    await opened()

    act(() => player().onStarted?.())
    act(() => player().onEnded(201000))

    await vi.waitFor(() =>
      expect(events).toEqual([
        ['d0', 'started', 0],
        ['d0', 'completed', 201000],
      ]),
    )
  })

  it('재생 중인 지정 곡을 새 후보로 이어 재생하면 새 후보의 started를 그때의 위치로 보낸다 (D-73)', async () => {
    spotifyConnected = true
    respond = (body) => ({
      action: 'play',
      candidates: [designated(`d${body.first_sentence_idx}`, 'sp-same')],
    })
    const { result, playingId } = await opened()
    act(() => player().onStarted?.())
    spotify.position.mockResolvedValue(73000)

    act(() => result.current.arrive(V1))
    await vi.waitFor(() => expect(playingId()).toBe('d5'))

    await vi.waitFor(() =>
      expect(events).toEqual([
        ['d0', 'started', 0],
        ['d5', 'started', 73000],
      ]),
    )
  })

  it('좋아요는 liked와 unliked를 번갈아 보내고, 지금 곡의 표시를 바꾼다', async () => {
    const { result } = await opened()
    audio.position.mockReturnValue(15000)
    expect(result.current.liked).toBe(false)

    act(() => result.current.like())
    expect(result.current.liked).toBe(true)
    act(() => result.current.like())
    expect(result.current.liked).toBe(false)

    await vi.waitFor(() =>
      expect(events).toEqual([
        ['e0', 'liked', 15000],
        ['e0', 'unliked', 15000],
      ]),
    )
  })

  it('좋아요를 누르기 전에 미리 받은 응답의 같은 곡도 좋아요로 보인다 (재생 규칙 8번)', async () => {
    respond = (body) => ({
      action: 'play',
      candidates: [embedding(`e${body.first_sentence_idx}`)].map((c) => ({
        ...c,
        track: { ...c.track, id: 'track-same' },
      })),
    })
    const { result, playingId } = await opened()

    act(() => result.current.like())
    act(() => result.current.arrive(V1))
    await vi.waitFor(() => expect(playingId()).toBe('e5'))

    expect(result.current.liked).toBe(true)
  })

  it('싫어요는 disliked를 보내고 음악을 멈추지 않고 다음 후보로 넘어가며, 되돌릴 수 있게 남긴다', async () => {
    twoSegments()
    const { result, playingId } = await opened()
    expect(playingId()).toBe('a0')
    audio.position.mockReturnValue(21000)

    act(() => result.current.dislike())

    expect(playingId()).toBe('b0')
    expect(result.current.music.status).toBe('playing')
    expect(result.current.disliked).toBe(false)
    expect(result.current.canUndoDislike).toBe(true)
    await vi.waitFor(() => expect(events).toEqual([['a0', 'disliked', 21000]]))
  })

  it('되돌리기는 싫어요한 후보로 undisliked를 보내고, 지금 곡은 그대로 둔다', async () => {
    twoSegments()
    const { result, playingId } = await opened()
    act(() => result.current.dislike())
    audio.position.mockReturnValue(12000)

    act(() => result.current.undoDislike())

    expect(playingId()).toBe('b0')
    expect(result.current.canUndoDislike).toBe(false)
    await vi.waitFor(() =>
      expect(events.map(([id, type]) => [id, type])).toEqual([
        ['a0', 'disliked'],
        ['a0', 'undisliked'],
      ]),
    )
  })

  it('다음 화면에 도착하면 되돌리기가 사라진다', async () => {
    twoSegments()
    const { result } = await opened()
    act(() => result.current.dislike())

    act(() => result.current.arrive(V1))

    expect(result.current.canUndoDislike).toBe(false)
  })

  it('후보를 모두 싫어요로 넘기면 곡 없음이 된다 (재생 규칙 6번)', async () => {
    twoSegments()
    const { result, playingId } = await opened()

    act(() => result.current.dislike())
    act(() => result.current.dislike())

    expect(playingId()).toBeNull()
    await vi.waitFor(() =>
      expect(events.map(([id, type]) => [id, type])).toEqual([
        ['a0', 'disliked'],
        ['b0', 'disliked'],
      ]),
    )
  })

  it('이미 싫어요한 후보(disliked: true)에서 누르면 undisliked만 보내고 곡은 그대로다', async () => {
    twoSegments({ disliked: true })
    const { result, playingId } = await opened()
    expect(playingId()).toBe('a0')
    expect(result.current.disliked).toBe(true)

    act(() => result.current.dislike())

    expect(playingId()).toBe('a0')
    expect(result.current.disliked).toBe(false)
    expect(result.current.canUndoDislike).toBe(false)
    await vi.waitFor(() =>
      expect(events.map(([id, type]) => [id, type])).toEqual([['a0', 'undisliked']]),
    )
  })

  it('지정 곡에 싫어요를 누르면 Spotify의 위치로 보내고 다음 후보로 넘어간다', async () => {
    spotifyConnected = true
    respond = (body) =>
      body.current_recommendation_id
        ? { action: 'keep' }
        : {
            action: 'play',
            candidates: [
              designated(`d${body.first_sentence_idx}`),
              embedding(`e${body.first_sentence_idx}`),
            ],
          }
    const { result, playingId } = await opened()
    spotify.position.mockResolvedValue(88000)

    act(() => result.current.dislike())

    expect(playingId()).toBe('e0')
    await vi.waitFor(() => expect(events).toEqual([['d0', 'disliked', 88000]]))
  })

  it('반응 요청이 실패해도 표시와 재생은 그대로다', async () => {
    eventStatus = 500
    const { result, playingId } = await opened()

    act(() => result.current.like())
    await vi.waitFor(() => expect(events).toHaveLength(1))

    expect(result.current.liked).toBe(true)
    expect(playingId()).toBe('e0')
  })
})
