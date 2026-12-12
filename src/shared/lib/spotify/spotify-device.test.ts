import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { prepareSpotifyDevice, takeSpotifyDevice } from './spotify-device'
import type { SpotifySdkWindow } from './spotify-sdk-types'

type Listener = (payload: unknown) => void

/** 가짜 Web Playback SDK 재생기 */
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

const win = window as SpotifySdkWindow
const installSdk = () => {
  win.Spotify = {
    Player: FakePlayer as unknown as NonNullable<SpotifySdkWindow['Spotify']>['Player'],
  }
}
const getToken = () => Promise.resolve<string | null>('token-1')

beforeEach(() => {
  FakePlayer.instances = []
  installSdk()
})

afterEach(() => {
  // 모듈에 남은 기기를 비운다.
  takeSpotifyDevice()
  delete win.Spotify
  delete win.onSpotifyWebPlaybackSDKReady
})

describe('prepareSpotifyDevice', () => {
  it('SDK가 있으면 같은 호출 안에서(기다림 없이) 재생기를 만들고 연결하고 깨운다', () => {
    prepareSpotifyDevice(getToken)

    expect(FakePlayer.instances).toHaveLength(1)
    const player = FakePlayer.instances[0] as FakePlayer
    expect(player.options.name).toBe('Diegesis')
    expect(player.connect).toHaveBeenCalledTimes(1)
    expect(player.activateElement).toHaveBeenCalledTimes(1)
  })

  it('이미 만든 기기가 있으면 새로 만들지 않고 깨우기만 한다', () => {
    prepareSpotifyDevice(getToken)
    prepareSpotifyDevice(getToken)

    expect(FakePlayer.instances).toHaveLength(1)
    const player = FakePlayer.instances[0] as FakePlayer
    expect(player.connect).toHaveBeenCalledTimes(1)
    expect(player.activateElement).toHaveBeenCalledTimes(2)
  })

  it('SDK가 아직 없으면 받은 뒤에 만들고 연결한다. 클릭 밖이라 깨우지는 않는다', async () => {
    delete win.Spotify
    prepareSpotifyDevice(getToken)
    expect(FakePlayer.instances).toHaveLength(0)

    installSdk()
    win.onSpotifyWebPlaybackSDKReady?.()

    await vi.waitFor(() => expect(FakePlayer.instances).toHaveLength(1))
    const player = FakePlayer.instances[0] as FakePlayer
    expect(player.connect).toHaveBeenCalledTimes(1)
    expect(player.activateElement).not.toHaveBeenCalled()
  })

  it('SDK를 받는 동안 리더가 먼저 가져가면(없음) 받은 뒤에도 만들지 않는다', async () => {
    delete win.Spotify
    prepareSpotifyDevice(getToken)
    expect(takeSpotifyDevice()).toBeNull()

    installSdk()
    win.onSpotifyWebPlaybackSDKReady?.()
    await Promise.resolve()
    await Promise.resolve()

    expect(FakePlayer.instances).toHaveLength(0)
  })
})

describe('takeSpotifyDevice', () => {
  it('만든 기기가 없으면 null', () => {
    expect(takeSpotifyDevice()).toBeNull()
  })

  it('ready가 먼저 왔으면 그 기기 ID를 돌려주고, 가져간 뒤에는 자리가 빈다', () => {
    prepareSpotifyDevice(getToken)
    const player = FakePlayer.instances[0] as FakePlayer
    player.emit('ready', { device_id: 'device-1' })

    const device = takeSpotifyDevice()

    expect(device?.player).toBe(player)
    expect(device?.deviceId).toBe('device-1')
    expect(takeSpotifyDevice()).toBeNull()
  })

  it('ready 전이거나 not_ready가 왔으면 기기 ID는 null', () => {
    prepareSpotifyDevice(getToken)
    expect(takeSpotifyDevice()?.deviceId).toBeNull()

    prepareSpotifyDevice(getToken)
    const player = FakePlayer.instances[1] as FakePlayer
    player.emit('ready', { device_id: 'device-2' })
    player.emit('not_ready', { device_id: 'device-2' })
    expect(takeSpotifyDevice()?.deviceId).toBeNull()
  })

  it('SDK가 토큰을 물으면, 가져가기 전에는 만든 쪽의 getToken을, 가져간 뒤에는 새 주인이 넘긴 처리기를 쓴다', async () => {
    prepareSpotifyDevice(getToken)
    const player = FakePlayer.instances[0] as FakePlayer

    const before = vi.fn()
    player.options.getOAuthToken(before)
    await vi.waitFor(() => expect(before).toHaveBeenCalledWith('token-1'))

    const device = takeSpotifyDevice()
    const owner = vi.fn()
    device?.setOAuth(owner)
    const after = vi.fn()
    player.options.getOAuthToken(after)

    expect(owner).toHaveBeenCalledWith(after)
  })
})
