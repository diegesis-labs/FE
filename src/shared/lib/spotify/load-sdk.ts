import type { SpotifySdk, SpotifySdkWindow } from './spotify-sdk-types'

const SDK_URL = 'https://sdk.scdn.co/spotify-player.js'

let loading: Promise<SpotifySdk> | null = null

/**
 * Web Playback SDK를 불러온다. 스크립트는 한 번만 넣는다.
 * SDK는 준비되면 `window.onSpotifyWebPlaybackSDKReady`를 부른다. 이미 `window.Spotify`가 있으면(목의 가짜 SDK 등) 그것을 쓴다.
 * 받지 못하면 거절하고, 다음에 부르면 다시 넣는다.
 */
export function loadSpotifySdk(): Promise<SpotifySdk> {
  const win = window as SpotifySdkWindow
  if (win.Spotify) return Promise.resolve(win.Spotify)

  loading ??= new Promise<SpotifySdk>((resolve, reject) => {
    win.onSpotifyWebPlaybackSDKReady = () => {
      if (win.Spotify) resolve(win.Spotify)
      else reject(new Error('Spotify SDK가 준비되지 않았습니다.'))
    }
    const script = document.createElement('script')
    script.src = SDK_URL
    script.async = true
    script.addEventListener('error', () => {
      script.remove()
      loading = null
      reject(new Error('Spotify SDK를 불러오지 못했습니다.'))
    })
    document.head.append(script)
  })
  return loading
}
