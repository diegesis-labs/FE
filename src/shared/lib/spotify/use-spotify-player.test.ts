import { cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { prepareSpotifyDevice, takeSpotifyDevice } from './spotify-device'
import { DEVICE_READY_TIMEOUT_MS, type SpotifyTarget, useSpotifyPlayer } from './use-spotify-player'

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
  readonly getCurrentState = vi.fn(() => Promise.resolve<unknown>(null))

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
  // 언마운트가 돌려놓은 기기(release)가 다음 테스트로 새지 않게, 먼저 떼고 자리를 비운다.
  cleanup()
  takeSpotifyDevice()
  delete (window as Window & { Spotify?: unknown }).Spotify
  vi.unstubAllGlobals()
})

/** 재생 요청이 404(기기 없음)면 다시 보내기까지 기다리는 시간 (shared/api의 DEVICE_RETRY_MS) */
const RETRY_MS = 1000

/** 다음 재생 요청 하나의 응답을 정한다 */
const nextPlay = (code: number) =>
  fetchMock.mockImplementationOnce(() => Promise.resolve(new Response(null, { status: code })))

function setup(
  initial: {
    enabled?: boolean
    target?: SpotifyTarget | null
    prepared?: boolean
    strict?: boolean
  } = {},
) {
  const handlers = {
    onStarted: vi.fn(),
    onEnded: vi.fn(),
    onUnavailable: vi.fn(),
    onBlocked: vi.fn(),
    onUnusable: vi.fn(),
  }
  const getToken = vi.fn(() => Promise.resolve<string | null>('token-1'))
  const refreshToken = vi.fn(() => Promise.resolve<string | null>('token-2'))
  const hook = renderHook(
    (props: { enabled: boolean; target: SpotifyTarget | null }) =>
      useSpotifyPlayer({
        ...props,
        prepared: initial.prepared,
        getToken,
        refreshToken,
        ...handlers,
      }),
    {
      initialProps: { enabled: initial.enabled ?? true, target: initial.target ?? null },
      reactStrictMode: initial.strict ?? false,
    },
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
  /** 재생 요청마다 보낸 기기 ID */
  const playDevices = () =>
    fetchMock.mock.calls.map(([url]) => new URL(String(url)).searchParams.get('device_id'))
  return { ...hook, handlers, getToken, player, ready, plays, playDevices }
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

  describe('책을 누를 때 만들어 둔 기기 이어받기(prepared)', () => {
    const prepareWithReady = (deviceId: string | null) => {
      prepareSpotifyDevice(() => Promise.resolve('token-0'))
      const p = FakePlayer.instances[0] as FakePlayer
      if (deviceId) p.emit('ready', { device_id: deviceId })
      return p
    }

    it('만들어 둔 기기를 가져와 새로 만들지 않고, 받아 둔 기기 ID로 바로 재생한다', async () => {
      const prepared = prepareWithReady('device-0')
      const { playDevices, result } = setup({ target: target(), prepared: true })

      await vi.waitFor(() => expect(playDevices()).toEqual(['device-0']))
      expect(FakePlayer.instances).toHaveLength(1)
      expect(prepared.connect).toHaveBeenCalledTimes(1)
      expect(result.current.ready).toBe(true)
    })

    it('가져온 기기의 ready가 나중에 오면 그때 재생한다', async () => {
      const prepared = prepareWithReady(null)
      const { playDevices } = setup({ target: target(), prepared: true })
      await Promise.resolve()
      expect(playDevices()).toEqual([])

      prepared.emit('ready', { device_id: 'device-0' })

      await vi.waitFor(() => expect(playDevices()).toEqual(['device-0']))
      expect(FakePlayer.instances).toHaveLength(1)
    })

    it('가져온 기기에 SDK가 토큰을 물으면 리더가 넘긴 getToken을 쓴다', async () => {
      const prepared = prepareWithReady('device-0')
      const { getToken } = setup({ target: null, prepared: true })
      await Promise.resolve()

      const callback = vi.fn()
      prepared.options.getOAuthToken(callback)

      await vi.waitFor(() => expect(callback).toHaveBeenCalledWith('token-1'))
      expect(getToken).toHaveBeenCalled()
    })

    it('prepared가 없으면 만들어 둔 기기가 있어도 가져가지 않고 새로 만든다', async () => {
      prepareWithReady('device-0')
      setup({ target: null })

      await vi.waitFor(() => expect(FakePlayer.instances).toHaveLength(2))
      expect(takeSpotifyDevice()?.player).toBe(FakePlayer.instances[0])
    })

    it('만들어 둔 기기가 없으면 지금처럼 새로 만든다', async () => {
      setup({ target: null, prepared: true })

      await vi.waitFor(() => expect(FakePlayer.instances).toHaveLength(1))
    })

    it('가져온 기기도 리더를 떠나면 멈추고 연결을 끊는다', async () => {
      const prepared = prepareWithReady('device-0')
      const { unmount } = setup({ target: null, prepared: true })
      await Promise.resolve()

      unmount()

      await vi.waitFor(() => expect(prepared.disconnect).toHaveBeenCalledTimes(1))
      expect(prepared.pause).toHaveBeenCalled()
      expect(takeSpotifyDevice()).toBeNull()
    })

    it('StrictMode처럼 떼었다 바로 다시 붙여도 만들어 둔 기기를 끊지 않고 그대로 쓴다', async () => {
      const prepared = prepareWithReady('device-0')
      const { playDevices } = setup({ target: target(), prepared: true, strict: true })

      await vi.waitFor(() => expect(playDevices()).toEqual(['device-0']))
      await new Promise((resolve) => setTimeout(resolve, 0))
      expect(FakePlayer.instances).toHaveLength(1)
      expect(prepared.disconnect).not.toHaveBeenCalled()
    })

    it('StrictMode에서 리더가 만든 기기도 다시 붙을 때 그대로 쓴다', async () => {
      const { ready, playDevices } = setup({ target: target(), prepared: true, strict: true })
      await ready()

      await vi.waitFor(() => expect(playDevices()).toEqual(['device-1']))
      await new Promise((resolve) => setTimeout(resolve, 0))
      expect(FakePlayer.instances).toHaveLength(1)
      expect((FakePlayer.instances[0] as FakePlayer).disconnect).not.toHaveBeenCalled()
    })
  })

  describe('사라진 기기 다시 만들기', () => {
    it('not_ready면 앞 재생기를 끊고 새로 만들며, 새 ready 뒤 지정 곡을 다시 요청한다', async () => {
      const { ready, playDevices } = setup({ target: target() })
      const first = await ready()
      await vi.waitFor(() => expect(playDevices()).toEqual(['device-1']))

      first.emit('not_ready', { device_id: 'device-1' })

      await vi.waitFor(() => expect(FakePlayer.instances).toHaveLength(2))
      expect(first.disconnect).toHaveBeenCalledTimes(1)
      const second = FakePlayer.instances[1] as FakePlayer
      expect(second.connect).toHaveBeenCalledTimes(1)
      second.emit('ready', { device_id: 'device-2' })
      await vi.waitFor(() => expect(playDevices()).toEqual(['device-1', 'device-2']))
    })

    it('끊은 앞 재생기의 늦은 이벤트는 무시한다', async () => {
      const { ready, playDevices, handlers } = setup({ target: target() })
      const first = await ready()
      await vi.waitFor(() => expect(playDevices()).toHaveLength(1))
      first.emit('not_ready', { device_id: 'device-1' })
      await vi.waitFor(() => expect(FakePlayer.instances).toHaveLength(2))

      first.emit('ready', { device_id: 'device-1' })
      first.emit('playback_error', { message: 'late' })
      first.emit('not_ready', { device_id: 'device-1' })
      await Promise.resolve()

      expect(playDevices()).toHaveLength(1)
      expect(handlers.onUnavailable).not.toHaveBeenCalled()
      expect(FakePlayer.instances).toHaveLength(2)
    })

    it('재생 요청이 재시도 뒤에도 404면 다시 만들고, 새 ready 뒤 같은 곡을 다시 요청한다', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      nextPlay(404)
      nextPlay(404)
      const { ready, playDevices, handlers } = setup({ target: target() })
      await ready()
      await vi.waitFor(() => expect(playDevices()).toHaveLength(1))
      await vi.advanceTimersByTimeAsync(RETRY_MS)

      await vi.waitFor(() => expect(FakePlayer.instances).toHaveLength(2))
      ;(FakePlayer.instances[1] as FakePlayer).emit('ready', { device_id: 'device-2' })

      await vi.waitFor(() => expect(playDevices()).toEqual(['device-1', 'device-1', 'device-2']))
      expect(handlers.onUnavailable).not.toHaveBeenCalled()
      const bodies = fetchMock.mock.calls.map(([, init]) => JSON.parse(String(init?.body)))
      expect(bodies.at(-1)).toMatchObject({ uris: [uri(TRACK)] })
    })

    it('지정 곡을 기다리는데 새 ready가 10초 안에 오지 않으면 Spotify를 쓸 수 없다고 알린다', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      const { ready, plays, handlers } = setup({ target: target() })
      const first = await ready()
      await vi.waitFor(() => expect(plays()).toHaveLength(1))
      first.emit('not_ready', { device_id: 'device-1' })
      await vi.waitFor(() => expect(FakePlayer.instances).toHaveLength(2))

      // vi.waitFor가 가짜 시간을 조금씩 넘기므로 경계에서 넉넉히 떨어져 본다.
      await vi.advanceTimersByTimeAsync(DEVICE_READY_TIMEOUT_MS - 500)
      expect(handlers.onUnusable).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(500)

      expect(handlers.onUnusable).toHaveBeenCalledTimes(1)
    })

    it('재생 성공 없이 연달아 두 번 다시 만든 뒤 또 사라지면 쓸 수 없다고 알린다', async () => {
      const { ready, plays, handlers } = setup({ target: target() })
      const first = await ready()
      await vi.waitFor(() => expect(plays()).toHaveLength(1))

      // 재생이 성공(204)했으니 셈은 0에서 시작한다. 새 기기는 ready 없이 바로 사라진다.
      first.emit('not_ready', {})
      await vi.waitFor(() => expect(FakePlayer.instances).toHaveLength(2))
      ;(FakePlayer.instances[1] as FakePlayer).emit('not_ready', {})
      await vi.waitFor(() => expect(FakePlayer.instances).toHaveLength(3))
      expect(handlers.onUnusable).not.toHaveBeenCalled()
      ;(FakePlayer.instances[2] as FakePlayer).emit('not_ready', {})

      await vi.waitFor(() => expect(handlers.onUnusable).toHaveBeenCalledTimes(1))
      expect(FakePlayer.instances).toHaveLength(3)
    })

    it('다시 만든 기기에서 재생이 성공하면 셈을 0으로 돌린다', async () => {
      const { ready, plays, handlers } = setup({ target: target() })
      const first = await ready()
      await vi.waitFor(() => expect(plays()).toHaveLength(1))

      first.emit('not_ready', {})
      await vi.waitFor(() => expect(FakePlayer.instances).toHaveLength(2))
      ;(FakePlayer.instances[1] as FakePlayer).emit('not_ready', {})
      await vi.waitFor(() => expect(FakePlayer.instances).toHaveLength(3))
      const third = FakePlayer.instances[2] as FakePlayer
      third.emit('ready', { device_id: 'device-3' })
      await vi.waitFor(() => expect(plays()).toHaveLength(2))

      third.emit('not_ready', {})
      await vi.waitFor(() => expect(FakePlayer.instances).toHaveLength(4))
      expect(handlers.onUnusable).not.toHaveBeenCalled()
    })

    it('지정 곡이 아닐 때 사라지면 다시 만들어 두되, 10초가 지나도 쓸 수 없다고 하지 않는다', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      const { ready, handlers } = setup({ target: null })
      const first = await ready()

      first.emit('not_ready', {})
      await vi.waitFor(() => expect(FakePlayer.instances).toHaveLength(2))
      await vi.advanceTimersByTimeAsync(DEVICE_READY_TIMEOUT_MS * 2)

      expect(handlers.onUnusable).not.toHaveBeenCalled()
    })

    it('기다리다 10초가 지난 뒤 지정 곡이 오면 그때 다시 만든다', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      const { ready, rerender } = setup({ target: null })
      const first = await ready()
      first.emit('not_ready', {})
      await vi.waitFor(() => expect(FakePlayer.instances).toHaveLength(2))
      await vi.advanceTimersByTimeAsync(DEVICE_READY_TIMEOUT_MS)

      rerender({ enabled: true, target: target() })

      await vi.waitFor(() => expect(FakePlayer.instances).toHaveLength(3))
    })
  })

  describe('pending(준비 중)', () => {
    it('지정 곡을 틀려는데 기기 준비 전이면 true, 재생 요청이 끝나면 false', async () => {
      let respond: (response: Response) => void = () => {}
      fetchMock.mockImplementationOnce(
        () =>
          new Promise<Response>((resolve) => {
            respond = resolve
          }),
      )
      const { ready, plays, result } = setup({ target: target() })
      expect(result.current.pending).toBe(true)

      await ready()
      await vi.waitFor(() => expect(plays()).toHaveLength(1))
      expect(result.current.pending).toBe(true)

      respond(new Response(null, { status: 204 }))
      await vi.waitFor(() => expect(result.current.pending).toBe(false))
    })

    it('곡이 없거나 일시정지면 false', async () => {
      const { result, rerender } = setup({ target: null })
      expect(result.current.pending).toBe(false)

      rerender({ enabled: true, target: target(TRACK, false) })
      expect(result.current.pending).toBe(false)
    })

    it('기기가 사라지면 새 기기에서 다시 재생될 때까지 true', async () => {
      const { ready, plays, result } = setup({ target: target() })
      const first = await ready()
      await vi.waitFor(() => expect(plays()).toHaveLength(1))
      await vi.waitFor(() => expect(result.current.pending).toBe(false))

      first.emit('not_ready', {})
      await vi.waitFor(() => expect(result.current.pending).toBe(true))

      await vi.waitFor(() => expect(FakePlayer.instances).toHaveLength(2))
      ;(FakePlayer.instances[1] as FakePlayer).emit('ready', { device_id: 'device-2' })
      await vi.waitFor(() => expect(plays()).toHaveLength(2))
      await vi.waitFor(() => expect(result.current.pending).toBe(false))
    })
  })
})

describe('useSpotifyPlayer — 반응 기록에 쓰는 시작·끝·위치 (Phase 38)', () => {
  /** 곡이 재생되는 중의 상태 */
  const playingState = (id: string, position: number, duration: number) => ({
    paused: false,
    position,
    duration,
    track_window: { current_track: { uri: uri(id) }, previous_tracks: [] },
  })

  it('재생 요청이 성공한 뒤 그 곡이 재생 중이라는 상태가 오면 시작을 한 번 알린다', async () => {
    const { ready, handlers, plays } = setup({ target: target() })
    const p = await ready()
    await vi.waitFor(() => expect(plays()).toHaveLength(1))
    await Promise.resolve()
    expect(handlers.onStarted).not.toHaveBeenCalled()

    p.emit('player_state_changed', playingState(TRACK, 0, 201000))
    p.emit('player_state_changed', { ...playingState(TRACK, 5000, 201000), paused: true })
    p.emit('player_state_changed', playingState(TRACK, 5000, 201000))

    expect(handlers.onStarted).toHaveBeenCalledTimes(1)
  })

  it('자동 재생이 막혀 소리가 나지 않으면 시작을 알리지 않는다', async () => {
    const { ready, handlers, plays } = setup({ target: target() })
    const p = await ready()
    await vi.waitFor(() => expect(plays()).toHaveLength(1))

    p.emit('autoplay_failed')
    p.emit('player_state_changed', { ...playingState(TRACK, 0, 201000), paused: true })

    expect(handlers.onBlocked).toHaveBeenCalledTimes(1)
    expect(handlers.onStarted).not.toHaveBeenCalled()
  })

  it('다른 곡이 재생 중이라는 상태로는 시작을 알리지 않는다', async () => {
    const { ready, handlers, plays } = setup({ target: target() })
    const p = await ready()
    await vi.waitFor(() => expect(plays()).toHaveLength(1))

    p.emit('player_state_changed', playingState(OTHER, 0, 201000))

    expect(handlers.onStarted).not.toHaveBeenCalled()
  })

  it('재생 요청이 실패하면 시작을 알리지 않는다', async () => {
    nextPlay(500)
    const { ready, handlers } = setup({ target: target() })
    await ready()

    await vi.waitFor(() => expect(handlers.onUnavailable).toHaveBeenCalledTimes(1))
    expect(handlers.onStarted).not.toHaveBeenCalled()
  })

  it('곡이 끝나면 마지막으로 받은 상태의 곡 길이를 끝의 위치로 준다', async () => {
    const { ready, handlers, plays } = setup({ target: target() })
    const p = await ready()
    await vi.waitFor(() => expect(plays()).toHaveLength(1))

    p.emit('player_state_changed', playingState(TRACK, 120000, 201000))
    p.emit('player_state_changed', endedState(TRACK))

    expect(handlers.onEnded).toHaveBeenCalledWith(201000)
  })

  it('곡 길이를 받은 적이 없으면 끝의 위치는 null이다', async () => {
    const { ready, handlers, plays } = setup({ target: target() })
    const p = await ready()
    await vi.waitFor(() => expect(plays()).toHaveLength(1))

    p.emit('player_state_changed', endedState(TRACK))

    expect(handlers.onEnded).toHaveBeenCalledWith(null)
  })

  it('position은 SDK의 지금 재생 상태에서 위치(정수 ms)를 주고, 알 수 없으면 null이다', async () => {
    const { ready, result } = setup({ target: target() })
    const p = await ready()

    p.getCurrentState.mockResolvedValueOnce(playingState(TRACK, 51000.4, 201000))
    await expect(result.current.position()).resolves.toBe(51000)

    p.getCurrentState.mockResolvedValueOnce(null)
    await expect(result.current.position()).resolves.toBeNull()

    p.getCurrentState.mockRejectedValueOnce(new Error('실패'))
    await expect(result.current.position()).resolves.toBeNull()
  })

  it('재생기가 없으면 position은 null이다', async () => {
    const { result } = setup({ enabled: false })

    await expect(result.current.position()).resolves.toBeNull()
  })
})
