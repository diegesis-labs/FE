import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { Candidate, PositionRequest, PositionResponse } from '@/entities/recommendation'
import type { SegmentTarget } from '@/shared/lib/audio'

import { type SceneView, useSceneMusic } from './use-scene-music'

// 오디오는 대역으로 두고, 훅이 넘긴 대상과 콜백을 잡는다.
type AudioHandlers = { onEnded: () => void; onError: () => void; onBlocked: () => void }
const audio = vi.hoisted(() => ({
  target: null as SegmentTarget | null,
  handlers: null as AudioHandlers | null,
  play: vi.fn(),
}))
vi.mock('@/shared/lib/audio', () => ({
  useSegmentAudio: (target: SegmentTarget | null, handlers: AudioHandlers) => {
    audio.target = target
    audio.handlers = handlers
    return { play: audio.play }
  },
}))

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
    },
  }
}

/**
 * 가짜 BE: 장면 하나가 챕터 전체를 덮는다.
 * 재생 중인 곡이 있으면 keep, 없으면 그 범위의 첫 문장 번호로 이름 붙인 후보 하나(`e<first>`)를 play.
 */
let respond: (body: PositionRequest) => PositionResponse
/** 응답을 붙잡아 두는 모드. 붙잡은 요청은 `release(i)`로 보낸다 */
let hold = false
let held: { body: PositionRequest; resolve: () => void }[] = []
let calls: PositionRequest[] = []

beforeEach(() => {
  calls = []
  held = []
  hold = false
  audio.target = null
  audio.handlers = null
  respond = (body) =>
    body.current_recommendation_id
      ? { action: 'keep' }
      : { action: 'play', candidates: [embedding(`e${body.first_sentence_idx}`)] }
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>((_url, init) => {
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
  const hook = renderHook(({ open }: { open: boolean }) => useSceneMusic('book-1', open), {
    initialProps: { open: false },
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
