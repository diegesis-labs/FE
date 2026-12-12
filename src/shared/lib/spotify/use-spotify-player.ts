import { useEffect, useEffectEvent, useRef, useState } from 'react'

import { loadSpotifySdk } from './load-sdk'
import { playTrack } from '../../api'
import type { SpotifyPlaybackState, SpotifyPlayer } from './spotify-sdk-types'

/** 재생할 Spotify 곡과 재생 여부 */
export type SpotifyTarget = { trackId: string; playing: boolean }

type SpotifyPlayerOptions = {
  /** 연결했고 쓸 수 있을 때만 재생기를 만든다 */
  enabled: boolean
  target: SpotifyTarget | null
  getToken: () => Promise<string | null>
  refreshToken: () => Promise<string | null>
  /** 곡을 끝까지 재생했다 */
  onEnded: () => void
  /** 이 곡을 재생할 수 없다 (재생 요청 실패, SDK의 재생 오류) */
  onUnavailable: () => void
  /** 브라우저가 사용자 조작 없는 재생을 막았다 */
  onBlocked: () => void
  /** 이 브라우저·계정에서 Spotify를 쓸 수 없다 (Premium 아님, SDK 미지원, 인증 실패, SDK를 받지 못함) */
  onUnusable: () => void
}

const isEndOf = (state: SpotifyPlaybackState | null, trackId: string) => {
  if (!state?.paused || state.position !== 0) return false
  const uri = `spotify:track:${trackId}`
  return state.track_window.previous_tracks.some((track) => track.uri === uri)
}

/**
 * Web Playback SDK로 브라우저 안에 재생 기기를 만들어 Spotify 곡을 재생한다 (Phase 34, BE docs/API.md 4.13절).
 * - 원하는 상태(`target`)를 받아 맞춘다. 새 곡이면 처음부터 재생하고, 같은 곡이면 멈춤·이어 재생만 한다.
 *   그래서 후보만 바뀌고 곡이 같으면(D-73) 소리가 끊기지 않는다.
 * - SDK에는 "곡이 끝남" 이벤트가 없어서, 멈춤·위치 0·그 곡이 지난 곡 목록에 있는 상태를 끝으로 본다.
 * - 재생 요청이 404(기기 없음)면 `playTrack`이 잠시 뒤 한 번 더 보낸다. 그사이 곡이 바뀌면 보내지 않고,
 *   일시정지했으면 재생된 뒤 멈춘다 (Phase 36).
 * - `activate`는 사용자 조작 안에서 불러 둔다. 그래야 뒤이은 재생을 브라우저가 막지 않는다.
 * - 리더를 떠나거나 꺼지면 멈추고 연결을 끊는다.
 */
export function useSpotifyPlayer(options: SpotifyPlayerOptions) {
  const { enabled, target } = options
  const playerRef = useRef<SpotifyPlayer | null>(null)
  const [deviceId, setDeviceId] = useState<string | null>(null)
  /** 지금 기기에 재생을 시킨 곡 */
  const startedRef = useRef<string | null>(null)
  /** 재생 요청의 번호. 곡이 바뀌거나 없어지면 늘린다. 404 뒤 다시 보낼 때 그 요청이 아직 마지막인지 본다 */
  const requestRef = useRef(0)
  /** 지금 곡의 끝을 이미 알렸는지 */
  const endedRef = useRef(false)

  const getToken = useEffectEvent(() => options.getToken())
  const refreshToken = useEffectEvent(() => options.refreshToken())
  const onState = useEffectEvent((state: SpotifyPlaybackState | null) => {
    const started = startedRef.current
    if (started === null || endedRef.current || !isEndOf(state, started)) return
    endedRef.current = true
    options.onEnded()
  })
  const onUnavailable = useEffectEvent(() => options.onUnavailable())
  const onBlocked = useEffectEvent(() => options.onBlocked())
  const onUnusable = useEffectEvent(() => options.onUnusable())
  /**
   * 재생 요청이 끝났을 때, 그사이 일시정지했으면 멈춘다. 일시정지는 요청이 가는 중에 `pause()`로 이미 했지만
   * 재생 요청(404 뒤 다시 보낸 것 포함)이 그 뒤에 도착하면 곡이 다시 울리기 때문이다 (Phase 36)
   */
  const settle = useEffectEvent((trackId: string) => {
    const latest = options.target
    if (startedRef.current !== trackId || latest?.trackId !== trackId || latest.playing) return
    void playerRef.current?.pause()
  })

  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    let player: SpotifyPlayer | null = null

    loadSpotifySdk()
      .then((sdk) => {
        if (cancelled) return
        player = new sdk.Player({
          name: 'Diegesis',
          getOAuthToken: (callback) => {
            // 토큰이 없으면(연결이 끊김, 확인 실패) SDK가 기다리기만 하므로 쓸 수 없다고 알린다.
            void getToken()
              .catch(() => null)
              .then((token) => {
                if (cancelled) return
                if (token) callback(token)
                else onUnusable()
              })
          },
        })
        player.addListener('ready', ({ device_id }: { device_id: string }) =>
          setDeviceId(device_id),
        )
        player.addListener('not_ready', () => setDeviceId(null))
        player.addListener('player_state_changed', (state: SpotifyPlaybackState | null) =>
          onState(state),
        )
        player.addListener('autoplay_failed', () => onBlocked())
        player.addListener('playback_error', () => onUnavailable())
        player.addListener('account_error', () => onUnusable())
        player.addListener('initialization_error', () => onUnusable())
        player.addListener('authentication_error', () => onUnusable())
        playerRef.current = player
        void player.connect()
      })
      .catch(() => {
        if (!cancelled) onUnusable()
      })

    return () => {
      cancelled = true
      if (player) {
        void player.pause()
        player.disconnect()
      }
      playerRef.current = null
      startedRef.current = null
      requestRef.current += 1
      setDeviceId(null)
    }
  }, [enabled])

  const trackId = target?.trackId ?? null
  const playing = target?.playing ?? false

  useEffect(() => {
    const player = playerRef.current
    if (deviceId === null || player === null) return
    if (trackId === null) {
      if (startedRef.current !== null) {
        startedRef.current = null
        requestRef.current += 1
        void player.pause()
      }
      return
    }
    if (startedRef.current === trackId) {
      void (playing ? player.resume() : player.pause())
      return
    }
    if (!playing) return
    startedRef.current = trackId
    endedRef.current = false
    const request = ++requestRef.current
    void playTrack({
      deviceId,
      trackId,
      getToken,
      refreshToken,
      // 404 뒤 기다리는 동안 다른 곡이나 곡 없음으로 바뀌었으면(같은 곡으로 돌아와 새로 보냈어도) 다시 보내지 않는다.
      shouldRetry: () => requestRef.current === request,
    }).then((result) => {
      if (result === 'playing') settle(trackId)
      else if (startedRef.current === trackId) onUnavailable()
    })
  }, [deviceId, trackId, playing])

  return {
    /** 재생 기기가 준비됐다 */
    ready: deviceId !== null,
    /** 사용자 조작(쪽 넘김, 음악 켜기) 안에서 부른다 */
    activate: () => {
      void playerRef.current?.activateElement()
    },
  }
}
