import { loadSpotifySdk } from './load-sdk'
import type { SpotifyPlayer, SpotifySdk, SpotifySdkWindow } from './spotify-sdk-types'

/** SDK가 토큰을 물을 때 부르는 처리기 (`Spotify.Player`의 `getOAuthToken`) */
export type OAuthHandler = (callback: (token: string) => void) => void

/** Web Playback SDK 재생 기기 하나와, 그 기기를 넘겨주고 받는 손잡이 */
export type SpotifyDevice = {
  player: SpotifyPlayer
  /** 지금까지 받은 기기 ID. `ready` 전이거나 `not_ready` 뒤면 null */
  readonly deviceId: string | null
  /** SDK가 토큰을 물을 때 부를 처리기를 지금 주인의 것으로 바꾼다 */
  setOAuth: (handler: OAuthHandler) => void
  /**
   * 리더가 놓는다(Effect 정리). 바로 끊지 않고 자리에 돌려놓았다가, 같은 차례 안에 다시 가져가지 않으면 멈추고 끊는다.
   * StrictMode처럼 떼었다 곧바로 다시 붙일 때 기기를 잃지 않게 하려는 것이다.
   */
  release: () => void
}

/** 만들어 둔 기기. 한 번에 하나다 */
let slot: SpotifyDevice | null = null
/** SDK를 받는 중인 준비. 리더가 먼저 가져가면(`takeSpotifyDevice`) 취소해 받은 뒤에도 만들지 않는다 */
let loading: { cancelled: boolean } | null = null

function discard(device: SpotifyDevice) {
  void device.player.pause().catch(() => {})
  device.player.disconnect()
}

/**
 * 재생기를 만든다. 연결(`connect`)은 부르는 쪽이 이벤트를 붙인 뒤에 한다.
 * 기기 ID는 모듈이 먼저 받아 적어 두므로, 넘겨받은 쪽이 `ready` 뒤에 와도 놓치지 않는다.
 */
export function createSpotifyDevice(sdk: SpotifySdk, oauth: OAuthHandler): SpotifyDevice {
  const state = { deviceId: null as string | null, oauth }
  const player = new sdk.Player({
    name: 'Diegesis',
    getOAuthToken: (callback) => state.oauth(callback),
  })
  player.addListener('ready', ({ device_id }: { device_id: string }) => {
    state.deviceId = device_id
  })
  player.addListener('not_ready', () => {
    state.deviceId = null
  })
  const device: SpotifyDevice = {
    player,
    get deviceId() {
      return state.deviceId
    },
    setOAuth: (handler) => {
      state.oauth = handler
    },
    release: () => {
      if (slot !== null) {
        discard(device)
        return
      }
      slot = device
      setTimeout(() => {
        if (slot !== device) return
        slot = null
        discard(device)
      }, 0)
    },
  }
  return device
}

/** 가져가기 전에 SDK가 토큰을 물으면 만든 쪽(책 목록)의 토큰을 준다. 없으면 주지 않는다(SDK는 기다린다) */
const oauthFrom =
  (getToken: () => Promise<string | null>): OAuthHandler =>
  (callback) => {
    void getToken()
      .catch(() => null)
      .then((token) => {
        if (token) callback(token)
      })
  }

/**
 * 책을 누르는 클릭 처리기 안에서 부른다 (Phase 37). Web Playback SDK로 재생 기기를 만들어 두고, 리더가 이어받는다.
 * - SDK가 받아져 있으면 같은 호출 안에서 만들고 연결하고 깨운다(`activateElement`는 사용자 조작 안에서만 효과가 있다).
 * - SDK가 아직 없으면 받은 뒤에 만들고 연결한다. 그때는 클릭 밖이라 깨우지 않는다(리더의 쪽 넘김이 깨운다).
 * - 이미 만들어 둔 기기가 있으면 새로 만들지 않고 깨우기만 한다.
 * 연결했는지는 부르는 쪽이 본다(연결하지 않았으면 부르지 않는다).
 */
export function prepareSpotifyDevice(getToken: () => Promise<string | null>) {
  if (slot) {
    void slot.player.activateElement()
    return
  }
  const sdk = (window as SpotifySdkWindow).Spotify
  if (sdk) {
    const device = createSpotifyDevice(sdk, oauthFrom(getToken))
    slot = device
    void device.player.connect()
    void device.player.activateElement()
    return
  }
  if (loading) return
  const job = { cancelled: false }
  loading = job
  loadSpotifySdk()
    .then((loaded) => {
      if (job.cancelled || slot) return
      const device = createSpotifyDevice(loaded, oauthFrom(getToken))
      slot = device
      void device.player.connect()
    })
    .catch(() => {}) // 받지 못하면 리더가 다시 받아 본다.
    .finally(() => {
      if (loading === job) loading = null
    })
}

/**
 * 만들어 둔(또는 리더가 놓은) 기기를 가져가고 자리를 비운다. 없으면 null. 리더의 재생기(`useSpotifyPlayer`의 `prepared`)만 부른다.
 * SDK를 받는 중인 준비는 취소한다. 리더가 자기 기기를 만들기 때문이다.
 */
export function takeSpotifyDevice(): SpotifyDevice | null {
  if (loading) {
    loading.cancelled = true
    loading = null
  }
  const taken = slot
  slot = null
  return taken
}
