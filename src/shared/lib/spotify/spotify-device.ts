import { loadSpotifySdk } from './load-sdk'
import type { SpotifyPlayer, SpotifySdk, SpotifySdkWindow } from './spotify-sdk-types'

/** SDK가 토큰을 물을 때 부르는 처리기 (`Spotify.Player`의 `getOAuthToken`) */
export type OAuthHandler = (callback: (token: string) => void) => void

/** 리더가 이어받는 기기 */
export type PreparedDevice = {
  player: SpotifyPlayer
  /** 가져간 순간까지 받은 기기 ID. `ready` 전이거나 `not_ready` 뒤면 null */
  deviceId: string | null
  /** SDK가 토큰을 물을 때 부를 처리기를 새 주인의 것으로 바꾼다 */
  setOAuth: (handler: OAuthHandler) => void
}

/** 만들어 둔 기기와, 그 기기의 이벤트·토큰 요청이 보는 값 */
type Slot = {
  player: SpotifyPlayer
  state: { deviceId: string | null; oauth: OAuthHandler }
}

/** 만들어 둔 기기. 한 번에 하나다 */
let slot: Slot | null = null
/** SDK를 받는 중인 준비. 리더가 먼저 가져가면(`takeSpotifyDevice`) 취소해 받은 뒤에도 만들지 않는다 */
let loading: { cancelled: boolean } | null = null

function create(sdk: SpotifySdk, getToken: () => Promise<string | null>): Slot {
  const state: Slot['state'] = {
    deviceId: null,
    // 가져가기 전에는 만든 쪽(책 목록)의 토큰을 준다. 토큰이 없으면 주지 않는다(SDK는 기다린다).
    oauth: (callback) => {
      void getToken()
        .catch(() => null)
        .then((token) => {
          if (token) callback(token)
        })
    },
  }
  const player = new sdk.Player({
    name: 'Diegesis',
    getOAuthToken: (callback) => state.oauth(callback),
  })
  // 리더가 늦게 와도 기기 ID를 놓치지 않게 모듈이 먼저 받아 적어 둔다.
  player.addListener('ready', ({ device_id }: { device_id: string }) => {
    state.deviceId = device_id
  })
  player.addListener('not_ready', () => {
    state.deviceId = null
  })
  void player.connect()
  return { player, state }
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
    slot = create(sdk, getToken)
    void slot.player.activateElement()
    return
  }
  if (loading) return
  const job = { cancelled: false }
  loading = job
  loadSpotifySdk()
    .then((loaded) => {
      if (job.cancelled || slot) return
      slot = create(loaded, getToken)
    })
    .catch(() => {}) // 받지 못하면 리더가 다시 받아 본다.
    .finally(() => {
      if (loading === job) loading = null
    })
}

/**
 * 만들어 둔 기기를 가져가고 자리를 비운다. 없으면 null. 리더의 재생기(`useSpotifyPlayer`의 `prepared`)만 부른다.
 * SDK를 받는 중인 준비는 취소한다. 리더가 자기 기기를 만들기 때문이다.
 */
export function takeSpotifyDevice(): PreparedDevice | null {
  if (loading) {
    loading.cancelled = true
    loading = null
  }
  const taken = slot
  slot = null
  if (!taken) return null
  return {
    player: taken.player,
    deviceId: taken.state.deviceId,
    setOAuth: (handler) => {
      taken.state.oauth = handler
    },
  }
}
