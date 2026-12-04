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
