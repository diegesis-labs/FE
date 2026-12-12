import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const SDK_URL = 'https://sdk.scdn.co/spotify-player.js'

type SdkWindow = Window & { Spotify?: unknown; onSpotifyWebPlaybackSDKReady?: () => void }
const win = window as SdkWindow

/** 모듈이 불러온 약속을 붙잡아 두므로 테스트마다 새로 불러온다 */
const load = async () => (await import('./load-sdk')).loadSpotifySdk
const scripts = () => [...document.querySelectorAll(`script[src="${SDK_URL}"]`)]

beforeEach(() => {
  vi.resetModules()
})

afterEach(() => {
  for (const script of scripts()) script.remove()
  delete win.Spotify
  delete win.onSpotifyWebPlaybackSDKReady
})

describe('loadSpotifySdk', () => {
  it('이미 SDK가 있으면 스크립트를 넣지 않고 그것을 쓴다', async () => {
    const sdk = { Player: vi.fn() }
    win.Spotify = sdk
    const loadSpotifySdk = await load()

    await expect(loadSpotifySdk()).resolves.toBe(sdk)
    expect(scripts()).toHaveLength(0)
  })

  it('스크립트를 한 번만 넣고, SDK가 준비됐다고 알리면 그 SDK로 끝난다', async () => {
    const loadSpotifySdk = await load()

    const first = loadSpotifySdk()
    const second = loadSpotifySdk()
    expect(scripts()).toHaveLength(1)

    const sdk = { Player: vi.fn() }
    win.Spotify = sdk
    win.onSpotifyWebPlaybackSDKReady?.()

    await expect(first).resolves.toBe(sdk)
    await expect(second).resolves.toBe(sdk)
    expect(scripts()).toHaveLength(1)
  })

  it('스크립트를 받지 못하면 거절하고, 다음에 부르면 다시 넣는다', async () => {
    const loadSpotifySdk = await load()

    const first = loadSpotifySdk()
    scripts()[0]?.dispatchEvent(new Event('error'))
    await expect(first).rejects.toThrow()

    void loadSpotifySdk().catch(() => {})
    expect(scripts()).toHaveLength(1)
  })
})
