// 목의 Spotify (Phase 34 H, BE docs/API.md 4.13절).
// 연결 상태는 localStorage에 두고, Web Playback SDK 대신 가짜 `window.Spotify.Player`를 둔다.
// 가짜 재생기는 소리를 내지 않는다. 재생 요청(MSW가 받는 api.spotify.com의 PUT)을 받으면 곡 길이 뒤 끝 상태를 보낸다.
import type { SpotifyPlaybackState, SpotifySdkWindow } from '@/shared/lib/spotify'

const CONNECTED_KEY = 'diegesis-mock-spotify'
const SCENARIO_KEY = 'diegesis-mock'
/** 목 지정 곡의 길이. 끝난 뒤(D-73)를 보기 쉽게 짧게 둔다 */
const TRACK_MS = 30_000
/** SDK가 기기를 준비하는 데 걸리는 시간 */
const READY_MS = 300

export function isMockSpotifyConnected() {
  return localStorage.getItem(CONNECTED_KEY) === 'connected'
}

export function setMockSpotifyConnected(connected: boolean) {
  if (connected) localStorage.setItem(CONNECTED_KEY, 'connected')
  else localStorage.removeItem(CONNECTED_KEY)
}

/** 시나리오: `spotify-free`(Premium 아님), `spotify-autoplay`(첫 재생이 막힘), `spotify-unavailable`(재생 요청 403) */
export const isSpotifyScenario = (
  name: 'spotify-free' | 'spotify-autoplay' | 'spotify-unavailable',
) => localStorage.getItem(SCENARIO_KEY) === name

type Listener = (payload: unknown) => void

/** 기기가 준비된 가짜 재생기. 재생 요청 핸들러가 마지막 것으로 곡을 넘긴다 */
const readyPlayers = new Set<FakePlayer>()
/** `spotify-autoplay`에서 이미 한 번 막았는지 */
let autoplayFailed = false

class FakePlayer {
  private readonly listeners = new Map<string, Listener[]>()
  private uri: string | null = null
  private remaining = 0
  private startedAt = 0
  private timer: ReturnType<typeof setTimeout> | null = null
  /** 자동 재생이 막혀 사용자 조작을 기다리는 중 */
  private waiting = false

  private readonly options: { getOAuthToken: (cb: (token: string) => void) => void }

  constructor(options: FakePlayer['options']) {
    this.options = options
  }

  addListener(event: string, listener: Listener) {
    this.listeners.set(event, [...(this.listeners.get(event) ?? []), listener])
    return true
  }

  private emit(event: string, payload: unknown = {}) {
    for (const listener of this.listeners.get(event) ?? []) listener(payload)
  }

  connect() {
    this.options.getOAuthToken(() => {})
    setTimeout(() => {
      if (isSpotifyScenario('spotify-free')) {
        this.emit('account_error', {
          message: 'This functionality is restricted to premium users only',
        })
        return
      }
      readyPlayers.add(this)
      this.emit('ready', { device_id: 'mock-device' })
    }, READY_MS)
    return Promise.resolve(true)
  }

  disconnect() {
    this.stopTimer()
    readyPlayers.delete(this)
  }

  activateElement() {
    return Promise.resolve()
  }

  /** 지금 재생 상태 (반응 기록의 위치, Phase 38) */
  getCurrentState(): Promise<SpotifyPlaybackState | null> {
    if (this.uri === null) return Promise.resolve(null)
    const playing = this.timer !== null
    const remaining = playing ? this.remaining - (Date.now() - this.startedAt) : this.remaining
    return Promise.resolve(this.state(!playing, TRACK_MS - remaining))
  }

  /** 재생 요청을 받았다. 처음부터 재생한다 */
  play(uri: string) {
    this.stopTimer()
    this.uri = uri
    this.remaining = TRACK_MS
    if (isSpotifyScenario('spotify-autoplay') && !autoplayFailed) {
      autoplayFailed = true
      this.waiting = true
      this.emit('autoplay_failed')
      return
    }
    this.run()
  }

  pause() {
    if (this.timer !== null) {
      this.remaining -= Date.now() - this.startedAt
      this.stopTimer()
      this.emitState(true, TRACK_MS - this.remaining)
    }
    return Promise.resolve()
  }

  resume() {
    if (this.uri !== null && this.timer === null && (this.remaining > 0 || this.waiting)) {
      this.waiting = false
      this.run()
    }
    return Promise.resolve()
  }

  private run() {
    this.startedAt = Date.now()
    this.emitState(false, TRACK_MS - this.remaining)
    this.timer = setTimeout(() => {
      this.timer = null
      this.remaining = 0
      // 실제 SDK처럼 끝나면 멈춤·위치 0·그 곡이 지난 곡 목록에 있는 상태를 보낸다.
      const uri = this.uri ?? ''
      const ended: SpotifyPlaybackState = {
        paused: true,
        position: 0,
        track_window: { current_track: { uri }, previous_tracks: [{ uri }] },
      }
      this.emit('player_state_changed', ended)
    }, this.remaining)
  }

  private state(paused: boolean, position: number): SpotifyPlaybackState {
    const uri = this.uri ?? ''
    return {
      paused,
      position,
      duration: TRACK_MS,
      track_window: { current_track: { uri }, previous_tracks: [] },
    }
  }

  private emitState(paused: boolean, position: number) {
    this.emit('player_state_changed', this.state(paused, position))
  }

  private stopTimer() {
    if (this.timer !== null) clearTimeout(this.timer)
    this.timer = null
  }
}

/** 목이 켜지면 가짜 SDK를 둔다. `loadSpotifySdk`는 `window.Spotify`가 있으면 스크립트를 넣지 않는다 */
export function installFakeSpotifySdk() {
  ;(window as SpotifySdkWindow).Spotify = {
    Player: FakePlayer as unknown as NonNullable<SpotifySdkWindow['Spotify']>['Player'],
  }
}

/** 재생 요청을 받은 기기에서 곡을 재생한다. 기기가 없으면 false (Spotify의 404와 같다) */
export function startMockPlayback(uri: string) {
  const player = [...readyPlayers].at(-1)
  if (!player) return false
  player.play(uri)
  return true
}
