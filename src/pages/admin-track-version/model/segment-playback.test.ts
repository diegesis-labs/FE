import { describe, expect, it } from 'vitest'

import { segmentPlaybackAction, segmentStartSeconds } from './segment-playback'

const segment = { start_ms: 42_500, end_ms: 96_000 }

describe('segmentStartSeconds', () => {
  it('구간의 시작을 초로 바꾼다 (audio.currentTime 단위)', () => {
    expect(segmentStartSeconds(segment)).toBe(42.5)
  })
})

describe('segmentPlaybackAction', () => {
  describe('재생 중 (timeupdate)', () => {
    it('구간 안이면 계속 듣는다', () => {
      expect(segmentPlaybackAction(segment, 42.5, 'timeupdate')).toBe('keep')
      expect(segmentPlaybackAction(segment, 95.9, 'timeupdate')).toBe('keep')
    })

    it('구간의 끝에 닿거나 지나면 멈춘다', () => {
      expect(segmentPlaybackAction(segment, 96, 'timeupdate')).toBe('stop')
      expect(segmentPlaybackAction(segment, 96.2, 'timeupdate')).toBe('stop')
    })

    // 위치를 옮긴 뒤의 timeupdate는 seeked보다 먼저 오고, 그때 audio.seeking은 이미 false다.
    // 끝을 1초 넘게 지나 있거나 시작보다 1초 넘게 앞이면 재생이 끝을 지난 것이 아니라 사용자가 옮긴 것이다.
    it('끝을 1초 안으로 지났으면 멈추고, 그보다 멀리 있으면 사용자가 옮긴 것으로 보고 구간 듣기만 끝낸다', () => {
      expect(segmentPlaybackAction(segment, 96.9, 'timeupdate')).toBe('stop')
      expect(segmentPlaybackAction(segment, 97, 'timeupdate')).toBe('release')
      expect(segmentPlaybackAction(segment, 150, 'timeupdate')).toBe('release')
    })

    it('시작보다 1초 넘게 앞이면 구간 듣기만 끝낸다', () => {
      expect(segmentPlaybackAction(segment, 41.6, 'timeupdate')).toBe('keep')
      expect(segmentPlaybackAction(segment, 41.4, 'timeupdate')).toBe('release')
      expect(segmentPlaybackAction(segment, 10, 'timeupdate')).toBe('release')
    })
  })

  describe('위치를 옮긴 뒤 (seeked)', () => {
    it('구간 안으로 옮기면 계속 듣는다', () => {
      expect(segmentPlaybackAction(segment, 42.5, 'seeked')).toBe('keep')
      expect(segmentPlaybackAction(segment, 60, 'seeked')).toBe('keep')
    })

    it('구간 밖으로 옮기면 멈추지 않고 구간 듣기만 끝낸다', () => {
      expect(segmentPlaybackAction(segment, 10, 'seeked')).toBe('release')
      expect(segmentPlaybackAction(segment, 96, 'seeked')).toBe('release')
      expect(segmentPlaybackAction(segment, 150, 'seeked')).toBe('release')
    })
  })
})
