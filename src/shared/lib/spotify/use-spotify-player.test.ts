import { renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { type SpotifyTarget, useSpotifyPlayer } from './use-spotify-player'

type Listener = (payload: unknown) => void

/** 가짜 Web Playback SDK. 만든 재생기와 붙은 이벤트를 잡아 두고 테스트가 이벤트를 보낸다 */
class FakePlayer {
  static instances: FakePlayer[] = []
  readonly listeners = new Map<string, Listener[]>()
  readonly connect = vi.fn(() => Promise.resolve(true))
  readonly disconnect = vi.fn()
  readonly pause = vi.fn(() => Promise.resolve())
  readonly resume = vi.fn(() => Promise.resolve())
  readonly activateElement = vi.fn(() => Promise.resolve())

  readonly options: { name: string; getOAuthToken: (cb: (token: string) => void) => void }

  constructor(options: FakePlayer['options']) {
    this.options = options
    FakePlayer.instances.push(this)
  }

  addListener(event: string, listener: Listener) {
    this.listeners.set(event, [...(this.listeners.get(event) ?? []), listener])
    return true
  }

  emit(event: string, payload: unknown = {}) {
    for (const listener of this.listeners.get(event) ?? []) listener(payload)
  }
}

const TRACK = '0aB1cD2eF3gH4iJ5kL6mN7'
const OTHER = '7nM6lK5jI4hG3fE2dC1bA0'
const uri = (id: string) => `spotify:track:${id}`

/** 곡이 끝났을 때 SDK가 보내는 상태: 멈춤, 위치 0, 그 곡이 지난 곡 목록에 있음 */
const endedState = (id: string) => ({
  paused: true,
  position: 0,
  track_window: { current_track: { uri: uri(id) }, previous_tracks: [{ uri: uri(id) }] },
})

let fetchMock: ReturnType<typeof vi.fn<typeof fetch>>
let playStatus = 204

beforeEach(() => {
  FakePlayer.instances = []
  playStatus = 204
  ;(window as Window & { Spotify?: unknown }).Spotify = { Player: FakePlayer }
  fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(new Response(null, { status: playStatus })))
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  vi.useRealTimers()
  delete (window as Window & { Spotify?: unknown }).Spotify
  vi.unstubAllGlobals()
})

/** 재생 요청이 404(기기 없음)면 다시 보내기까지 기다리는 시간 (shared/api의 DEVICE_RETRY_MS) */
const RETRY_MS = 1000

/** 다음 재생 요청 하나의 응답을 정한다 */
const nextPlay = (code: number) =>
  fetchMock.mockImplementationOnce(() => Promise.resolve(new Response(null, { status: code })))

function setup(initial: { enabled?: boolean; target?: SpotifyTarget | null } = {}) {
  const handlers = {
    onEnded: vi.fn(),
    onUnavailable: vi.fn(),
    onBlocked: vi.fn(),
    onUnusable: vi.fn(),
  }
  const getToken = vi.fn(() => Promise.resolve<string | null>('token-1'))
  const refreshToken = vi.fn(() => Promise.resolve<string | null>('token-2'))
  const hook = renderHook(
    (props: { enabled: boolean; target: SpotifyTarget | null }) =>
      useSpotifyPlayer({ ...props, getToken, refreshToken, ...handlers }),
    { initialProps: { enabled: initial.enabled ?? true, target: initial.target ?? null } },
  )
  const player = async () => {
    await vi.waitFor(() => expect(FakePlayer.instances).toHaveLength(1))
    return FakePlayer.instances[0] as FakePlayer
  }
  const ready = async () => {
    const p = await player()
    p.emit('ready', { device_id: 'device-1' })
    return p
  }
  const plays = () => fetchMock.mock.calls.map(([url]) => new URL(String(url)).pathname)
  return { ...hook, handlers, getToken, player, ready, plays }
}

const target = (trackId = TRACK, playing = true): SpotifyTarget => ({ trackId, playing })

describe('useSpotifyPlayer', () => {
  it('꺼져 있으면(연결하지 않음) 재생기를 만들지 않는다', async () => {
    setup({ enabled: false, target: target() })
    await Promise.resolve()

    expect(FakePlayer.instances).toHaveLength(0)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('켜지면 재생기를 만들어 연결하고, SDK가 토큰을 물으면 받아 둔 토큰을 준다', async () => {
    const { player } = setup()
    const p = await player()

    expect(p.options.name).toBe('Diegesis')
    expect(p.connect).toHaveBeenCalled()
    const token = await new Promise<string>((resolve) => p.options.getOAuthToken(resolve))
    expect(token).toBe('token-1')
  })

  it('기기가 준비된 뒤에 곡을 재생하고, 같은 곡이면 다시 재생하지 않는다', async () => {
    const { ready, rerender, plays, result } = setup({ target: target() })
    await Promise.resolve()
    expect(fetchMock).not.toHaveBeenCalled()

    await ready()
    await vi.waitFor(() => expect(plays()).toEqual(['/v1/me/player/play']))
    await vi.waitFor(() => expect(result.current.ready).toBe(true))

    rerender({ enabled: true, target: target() })
    await Promise.resolve()
    expect(plays()).toHaveLength(1)
  })

  it('다른 곡이면 새로 재생한다', async () => {
    const { ready, rerender, plays } = setup({ target: target() })
    await ready()
    await vi.waitFor(() => expect(plays()).toHaveLength(1))

    rerender({ enabled: true, target: target(OTHER) })

    await vi.waitFor(() => expect(plays()).toHaveLength(2))
    expect(JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body))).toMatchObject({
      uris: [uri(OTHER)],
    })
  })

  it('playing이 false면 멈추고, 다시 true면 그 자리에서 이어 재생한다', async () => {
    const { ready, rerender, plays } = setup({ target: target() })
    const p = await ready()
    await vi.waitFor(() => expect(plays()).toHaveLength(1))

    rerender({ enabled: true, target: target(TRACK, false) })
    await vi.waitFor(() => expect(p.pause).toHaveBeenCalledTimes(1))
    rerender({ enabled: true, target: target(TRACK, true) })
    await vi.waitFor(() => expect(p.resume).toHaveBeenCalledTimes(1))

    expect(plays()).toHaveLength(1)
  })

  it('곡이 끝나면 끝을 한 번만 알린다', async () => {
    const { ready, handlers, plays } = setup({ target: target() })
    const p = await ready()
    await vi.waitFor(() => expect(plays()).toHaveLength(1))

    p.emit('player_state_changed', endedState(TRACK))
    p.emit('player_state_changed', endedState(TRACK))

    expect(handlers.onEnded).toHaveBeenCalledTimes(1)
  })

  it('중간에 멈춘 상태나 다른 곡의 끝은 끝으로 보지 않는다', async () => {
    const { ready, handlers, plays } = setup({ target: target() })
    const p = await ready()
    await vi.waitFor(() => expect(plays()).toHaveLength(1))

    p.emit('player_state_changed', {
      paused: true,
      position: 51000,
      track_window: { current_track: { uri: uri(TRACK) }, previous_tracks: [] },
    })
    p.emit('player_state_changed', endedState(OTHER))
    p.emit('player_state_changed', null)

    expect(handlers.onEnded).not.toHaveBeenCalled()
  })

  it('재생 요청이 403이거나 SDK가 재생 오류를 내면 재생할 수 없다고 알린다', async () => {
    playStatus = 403
    const { ready, handlers } = setup({ target: target() })
    const p = await ready()
    await vi.waitFor(() => expect(handlers.onUnavailable).toHaveBeenCalledTimes(1))

    p.emit('playback_error', { message: 'Cannot play track' })
    expect(handlers.onUnavailable).toHaveBeenCalledTimes(2)
  })

  it('자동 재생이 막히면 막힘을, Premium이 아니거나 SDK를 쓸 수 없으면 쓸 수 없음을 알린다', async () => {
    const { ready, handlers } = setup()
    const p = await ready()

    p.emit('autoplay_failed')
    expect(handlers.onBlocked).toHaveBeenCalledTimes(1)

    p.emit('account_error', { message: 'premium required' })
    p.emit('initialization_error', { message: 'not supported' })
    p.emit('authentication_error', { message: 'bad token' })
    expect(handlers.onUnusable).toHaveBeenCalledTimes(3)
  })

  it('SDK가 토큰을 물었는데 토큰이 없으면(연결이 끊김) 쓸 수 없다고 알린다', async () => {
    const { player, handlers, getToken } = setup()
    getToken.mockResolvedValueOnce(null)
    const p = await player()

    const callback = vi.fn()
    p.options.getOAuthToken(callback)

    await vi.waitFor(() => expect(handlers.onUnusable).toHaveBeenCalledTimes(1))
    expect(callback).not.toHaveBeenCalled()
  })

  it('activate는 사용자 조작 안에서 재생기를 깨운다', async () => {
    const { player, result } = setup()
    const p = await player()

    result.current.activate()

    expect(p.activateElement).toHaveBeenCalledTimes(1)
  })

  it('대상이 없어지면 멈추고, 리더를 떠나면(언마운트) 멈추고 연결을 끊는다', async () => {
    const { ready, rerender, unmount, plays } = setup({ target: target() })
    const p = await ready()
    await vi.waitFor(() => expect(plays()).toHaveLength(1))

    rerender({ enabled: true, target: null })
    await vi.waitFor(() => expect(p.pause).toHaveBeenCalledTimes(1))

    unmount()
    expect(p.disconnect).toHaveBeenCalledTimes(1)
  })

  describe('재생 요청이 404(기기 없음)일 때', () => {
    it('잠시 뒤 다시 보내 재생되면 재생할 수 없다고 알리지 않는다', async () => {
      nextPlay(404)
      const { ready, plays, handlers } = setup({ target: target() })
      await ready()
      await vi.waitFor(() => expect(plays()).toHaveLength(1))

      vi.useFakeTimers()
      await vi.advanceTimersByTimeAsync(RETRY_MS)
      vi.useRealTimers()

      await vi.waitFor(() => expect(plays()).toHaveLength(2))
      await Promise.resolve()
      expect(handlers.onUnavailable).not.toHaveBeenCalled()
    })

    it('기다리는 동안 다른 곡으로 바뀌면 앞 곡을 다시 보내지 않는다', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      nextPlay(404)
      const { ready, plays, rerender } = setup({ target: target() })
      await ready()
      await vi.waitFor(() => expect(plays()).toHaveLength(1))

      rerender({ enabled: true, target: target(OTHER) })
      await vi.waitFor(() => expect(plays()).toHaveLength(2))
      await vi.advanceTimersByTimeAsync(RETRY_MS * 2)

      const bodies = fetchMock.mock.calls.map(([, init]) => JSON.parse(String(init?.body)))
      expect(bodies).toEqual([
        expect.objectContaining({ uris: [uri(TRACK)] }),
        expect.objectContaining({ uris: [uri(OTHER)] }),
      ])
    })

    it('기다리는 동안 다른 곡을 거쳐 같은 곡으로 돌아와도, 앞 요청은 다시 보내지 않는다', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      nextPlay(404)
      const { ready, plays, rerender } = setup({ target: target() })
      await ready()
      await vi.waitFor(() => expect(plays()).toHaveLength(1))

      rerender({ enabled: true, target: target(OTHER) })
      await vi.waitFor(() => expect(plays()).toHaveLength(2))
      rerender({ enabled: true, target: target() })
      await vi.waitFor(() => expect(plays()).toHaveLength(3))
      await vi.advanceTimersByTimeAsync(RETRY_MS * 2)

      expect(plays()).toHaveLength(3)
    })
  })

  it('재생 요청이 끝나기 전에 일시정지했으면, 재생된 뒤 멈춘다', async () => {
    let respond: (response: Response) => void = () => {}
    fetchMock.mockImplementationOnce(
      () =>
        new Promise<Response>((resolve) => {
          respond = resolve
        }),
    )
    const { ready, plays, rerender } = setup({ target: target() })
    const p = await ready()
    await vi.waitFor(() => expect(plays()).toHaveLength(1))

    rerender({ enabled: true, target: target(TRACK, false) })
    await vi.waitFor(() => expect(p.pause).toHaveBeenCalledTimes(1))

    respond(new Response(null, { status: 204 }))
    await vi.waitFor(() => expect(p.pause).toHaveBeenCalledTimes(2))
    expect(p.resume).not.toHaveBeenCalled()
  })
})
