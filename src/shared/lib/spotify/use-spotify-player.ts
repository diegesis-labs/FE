import { useEffect, useEffectEvent, useRef, useState } from 'react'

import { loadSpotifySdk } from './load-sdk'
import {
  createSpotifyDevice,
  type OAuthHandler,
  type SpotifyDevice,
  takeSpotifyDevice,
} from './spotify-device'
import { playTrack } from '../../api'
import type { SpotifyPlaybackState, SpotifyPlayer } from './spotify-sdk-types'

/** 재생할 Spotify 곡과 재생 여부 */
export type SpotifyTarget = { trackId: string; playing: boolean }

type SpotifyPlayerOptions = {
  /** 연결했고 쓸 수 있을 때만 재생기를 만든다 */
  enabled: boolean
  target: SpotifyTarget | null
  /** 책을 누를 때 만들어 둔 기기(`prepareSpotifyDevice`)가 있으면 이어받는다. 리더만 켠다 (Phase 37) */
  prepared?: boolean
  getToken: () => Promise<string | null>
  refreshToken: () => Promise<string | null>
  /** 곡이 실제로 재생되기 시작했다(그 곡이 재생 중이라는 상태가 처음 왔다). 곡마다 한 번이다 (Phase 38) */
  onStarted?: () => void
  /** 곡을 끝까지 재생했다. 마지막으로 받은 상태의 곡 길이(ms)를 준다. 받은 적이 없으면 null */
  onEnded: (positionMs: number | null) => void
  /** 이 곡을 재생할 수 없다 (재생 요청 실패, SDK의 재생 오류) */
  onUnavailable: () => void
  /** 브라우저가 사용자 조작 없는 재생을 막았다 */
  onBlocked: () => void
  /**
   * 이 브라우저·계정에서 Spotify를 쓸 수 없다 (Premium 아님, SDK 미지원, 인증 실패, SDK를 받지 못함,
   * 지정 곡을 기다리는데 기기를 다시 만들어도 준비되지 않음)
   */
  onUnusable: () => void
}

/** 기기를 만든 뒤 `ready`를 기다리는 시간. 지정 곡을 기다리는 중에 넘으면 Spotify를 쓸 수 없다고 본다 (Phase 37) */
export const DEVICE_READY_TIMEOUT_MS = 10_000

/** 지정 곡을 기다리는 동안, 재생이 한 번도 성공하지 못한 채 기기를 다시 만들 수 있는 횟수 (Phase 37) */
const MAX_RECREATE = 2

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
 * - `prepared`면 책을 누를 때 만들어 둔 기기를 이어받는다. 없으면 새로 만든다 (Phase 37).
 * - 기기가 사라지면(`not_ready`, 다시 보내도 404) 앞 재생기를 끊고 새로 만들고, 준비되면 지정 곡을 처음부터 다시 요청한다.
 *   지정 곡을 기다리는데 `DEVICE_READY_TIMEOUT_MS` 안에 준비되지 않거나, 재생 성공 없이 `MAX_RECREATE`번 다시 만든 뒤에도
 *   또 사라지면 `onUnusable`을 부른다. 지정 곡을 기다리지 않을 때는 다시 만들어 두기만 한다 (Phase 37).
 * - 돌려준 `pending`은 지정 곡을 틀려는데 기기를 준비하거나 재생 요청을 보내는 중인지다. 리더가 로딩을 보인다.
 * - `activate`는 사용자 조작 안에서 불러 둔다. 그래야 뒤이은 재생을 브라우저가 막지 않는다.
 * - 리더를 떠나거나 꺼지면 멈추고 연결을 끊는다. `prepared`면 같은 차례 안에 다시 붙을 때(StrictMode) 그 기기를 다시 쓴다.
 */
export function useSpotifyPlayer(options: SpotifyPlayerOptions) {
  const { enabled, target, prepared = false } = options
  const playerRef = useRef<SpotifyPlayer | null>(null)
  const [deviceId, setDeviceId] = useState<string | null>(null)
  /** 지금 기기에서 재생이 시작된 곡. 화면의 `pending`이 본다 */
  const [playedTrack, setPlayedTrack] = useState<string | null>(null)
  /** 지금 기기에 재생을 시킨 곡 */
  const startedRef = useRef<string | null>(null)
  /** 재생 요청의 번호. 곡이 바뀌거나 없어지거나 기기를 잃으면 늘린다. 늦게 온 결과와 404 뒤 재시도를 버린다 */
  const requestRef = useRef(0)
  /** 지금 곡의 끝을 이미 알렸는지 */
  const endedRef = useRef(false)
  /** 지금 곡에서 마지막으로 받은 곡 길이. 끝난 상태는 위치가 0이라 끝의 위치로 이 값을 쓴다 */
  const durationRef = useRef<number | null>(null)
  /** 지금 곡의 시작을 이미 알렸는지. 재생 요청이 성공해도 자동 재생이 막히면 소리가 나지 않아서 상태로 본다 */
  const notifiedRef = useRef(false)
  /** 기기를 잃었을 때 다시 만드는 함수. 켜져 있는 동안 재생기 Effect가 넣어 둔다 */
  const recoverRef = useRef<(() => void) | null>(null)
  /** 지정 곡을 기다리지 않을 때 기기를 만들다 `ready` 없이 시간이 지났다. 지정 곡이 오면 다시 만든다 */
  const expiredRef = useRef(false)
  /** 재생 성공 없이 지정 곡을 기다리며 다시 만든 횟수 */
  const recreatedRef = useRef(0)

  const getToken = useEffectEvent(() => options.getToken())
  const refreshToken = useEffectEvent(() => options.refreshToken())
  const onState = useEffectEvent((state: SpotifyPlaybackState | null) => {
    const started = startedRef.current
    if (started === null || endedRef.current) return
    if (!isEndOf(state, started)) {
      if (state?.track_window.current_track?.uri !== `spotify:track:${started}`) return
      if (state.duration) durationRef.current = Math.floor(state.duration)
      if (!state.paused && !notifiedRef.current) {
        notifiedRef.current = true
        options.onStarted?.()
      }
      return
    }
    endedRef.current = true
    options.onEnded(durationRef.current)
  })
  const onUnavailable = useEffectEvent(() => options.onUnavailable())
  const onBlocked = useEffectEvent(() => options.onBlocked())
  const onUnusable = useEffectEvent(() => options.onUnusable())
  /** 지금 지정 곡을 틀려는 중인지 (대상이 있고 재생 중) */
  const wantsSound = useEffectEvent(() => options.target?.playing === true)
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
    let disposed = false
    /** 지금 쓰는 기기. 끊은 앞 재생기의 늦은 이벤트를 버리려고 견준다 */
    let device: SpotifyDevice | null = null
    let current: SpotifyPlayer | null = null
    let readyTimer: ReturnType<typeof setTimeout> | null = null

    const stopWaiting = () => {
      if (readyTimer !== null) clearTimeout(readyTimer)
      readyTimer = null
    }
    const waitForReady = () => {
      stopWaiting()
      expiredRef.current = false
      readyTimer = setTimeout(() => {
        readyTimer = null
        if (disposed) return
        if (wantsSound()) onUnusable()
        else expiredRef.current = true
      }, DEVICE_READY_TIMEOUT_MS)
    }

    // 토큰이 없으면(연결이 끊김, 확인 실패) SDK가 기다리기만 하므로 쓸 수 없다고 알린다.
    const oauth: OAuthHandler = (callback) => {
      void getToken()
        .catch(() => null)
        .then((token) => {
          if (disposed) return
          if (token) callback(token)
          else onUnusable()
        })
    }

    const attach = (player: SpotifyPlayer) => {
      current = player
      playerRef.current = player
      const mine = () => !disposed && current === player
      player.addListener('ready', ({ device_id }: { device_id: string }) => {
        if (!mine()) return
        stopWaiting()
        setDeviceId(device_id)
      })
      player.addListener('not_ready', () => {
        if (mine()) recover()
      })
      player.addListener('player_state_changed', (state: SpotifyPlaybackState | null) => {
        if (mine()) onState(state)
      })
      player.addListener('autoplay_failed', () => {
        if (mine()) onBlocked()
      })
      player.addListener('playback_error', () => {
        if (mine()) onUnavailable()
      })
      for (const event of [
        'account_error',
        'initialization_error',
        'authentication_error',
      ] as const) {
        player.addListener(event, () => {
          if (mine()) onUnusable()
        })
      }
    }

    const create = () => {
      waitForReady()
      loadSpotifySdk()
        .then((sdk) => {
          if (disposed) return
          device = createSpotifyDevice(sdk, oauth)
          attach(device.player)
          void device.player.connect()
        })
        .catch(() => {
          if (!disposed) onUnusable()
        })
    }

    /** 기기를 잃었다. 앞 재생기를 끊고 새로 만든다. 지정 곡을 기다리는 중이면 횟수를 센다 */
    const recover = () => {
      const lost = current
      current = null
      device = null
      playerRef.current = null
      if (lost) {
        void lost.pause().catch(() => {})
        lost.disconnect()
      }
      startedRef.current = null
      requestRef.current += 1
      setDeviceId(null)
      setPlayedTrack(null)
      if (wantsSound()) {
        if (recreatedRef.current >= MAX_RECREATE) {
          stopWaiting()
          onUnusable()
          return
        }
        recreatedRef.current += 1
      }
      create()
    }
    recoverRef.current = recover

    const taken = prepared ? takeSpotifyDevice() : null
    if (taken) {
      device = taken
      taken.setOAuth(oauth)
      attach(taken.player)
      const known = taken.deviceId
      if (known) {
        // Effect 안에서 바로 state를 바꾸지 않고 다음 차례에 넣는다.
        void Promise.resolve().then(() => {
          if (!disposed && current === taken.player) setDeviceId(known)
        })
      } else {
        waitForReady()
      }
    } else {
      create()
    }

    return () => {
      disposed = true
      stopWaiting()
      recoverRef.current = null
      // 이어받는 리더(prepared)는 기기를 바로 끊지 않고 돌려놓는다. 곧바로 다시 붙으면(StrictMode) 그대로 쓰고,
      // 아니면(리더를 떠남) 모듈이 멈추고 끊는다. 그 밖에는 바로 멈추고 끊는다.
      if (device && prepared) {
        device.release()
      } else if (current) {
        void current.pause()
        current.disconnect()
      }
      device = null
      current = null
      playerRef.current = null
      startedRef.current = null
      requestRef.current += 1
      setDeviceId(null)
      setPlayedTrack(null)
    }
  }, [enabled, prepared])

  const trackId = target?.trackId ?? null
  const playing = target?.playing ?? false

  useEffect(() => {
    // 기기를 만들다 시간이 지난 뒤(지정 곡을 기다리지 않던 때) 지정 곡이 오면 다시 만든다.
    if (trackId !== null && playing && deviceId === null && expiredRef.current) {
      expiredRef.current = false
      recoverRef.current?.()
      return
    }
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
    durationRef.current = null
    notifiedRef.current = false
    const request = ++requestRef.current
    void playTrack({
      deviceId,
      trackId,
      getToken,
      refreshToken,
      // 404 뒤 기다리는 동안 다른 곡이나 곡 없음으로 바뀌었으면(같은 곡으로 돌아와 새로 보냈어도) 다시 보내지 않는다.
      shouldRetry: () => requestRef.current === request,
    }).then((result) => {
      if (requestRef.current !== request) return
      if (result === 'playing') {
        recreatedRef.current = 0
        setPlayedTrack(trackId)
        settle(trackId)
      } else if (result === 'no_device') {
        recoverRef.current?.()
      } else {
        onUnavailable()
      }
    })
  }, [deviceId, trackId, playing])

  return {
    /** 재생 기기가 준비됐다 */
    ready: deviceId !== null,
    /** 지정 곡을 틀려는데 기기를 준비하거나 재생 요청을 보내는 중이다 */
    pending: trackId !== null && playing && (deviceId === null || playedTrack !== trackId),
    /** 사용자 조작(쪽 넘김, 음악 켜기) 안에서 부른다 */
    activate: () => {
      void playerRef.current?.activateElement()
    },
    /** 지금 재생 위치(곡 전체 기준, 정수 ms). 알 수 없으면 null. 처리기에서만 부른다 (Phase 38) */
    position: (): Promise<number | null> => {
      const player = playerRef.current
      if (!player) return Promise.resolve(null)
      return player
        .getCurrentState()
        .then((state) => (state ? Math.floor(state.position) : null))
        .catch(() => null)
    },
  }
}
