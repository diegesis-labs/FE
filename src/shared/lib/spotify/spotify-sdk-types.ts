// Spotify Web Playback SDK에서 쓰는 만큼만 적은 타입 (https://developer.spotify.com/documentation/web-playback-sdk/reference).
// `@types/spotify-web-playback-sdk`를 받지 않고 필요한 것만 둔다 (Phase 34 "새 의존성").

export type SpotifyTrackRef = { uri: string }

export type SpotifyPlaybackState = {
  paused: boolean
  position: number
  /** 곡 길이(ms) */
  duration?: number
  track_window: {
    current_track: SpotifyTrackRef | null
    previous_tracks: SpotifyTrackRef[]
  }
}

export type SpotifyPlayerEvent =
  | 'ready'
  | 'not_ready'
  | 'player_state_changed'
  | 'autoplay_failed'
  | 'playback_error'
  | 'account_error'
  | 'initialization_error'
  | 'authentication_error'

export type SpotifyPlayer = {
  connect: () => Promise<boolean>
  disconnect: () => void
  pause: () => Promise<void>
  resume: () => Promise<void>
  activateElement: () => Promise<void>
  getCurrentState: () => Promise<SpotifyPlaybackState | null>
  addListener: (event: SpotifyPlayerEvent, listener: (payload: never) => void) => boolean
}

export type SpotifyPlayerOptions = {
  name: string
  getOAuthToken: (callback: (token: string) => void) => void
  volume?: number
}

export type SpotifySdk = {
  Player: new (options: SpotifyPlayerOptions) => SpotifyPlayer
}

export type SpotifySdkWindow = Window & {
  Spotify?: SpotifySdk
  onSpotifyWebPlaybackSDKReady?: () => void
}
