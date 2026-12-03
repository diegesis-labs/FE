import { describe, expect, it } from 'vitest'

import { formatDateTime } from './format-date-time'

describe('formatDateTime', () => {
  // 브라우저 시간대로 보여 주므로, 기대값이 실행 환경의 시간대에 따라 바뀌지 않게 로컬 시각으로 ISO 값을 만든다.
  it('ISO 시각을 실행 환경의 시간대, 24시간제 한국어 형식으로 바꾼다', () => {
    const local = new Date(2026, 11, 1, 14, 12).toISOString()
    expect(formatDateTime(local)).toBe('2026. 12. 1. 14:12')
  })

  it('자정은 00시로 쓴다 (24시가 아님)', () => {
    const local = new Date(2026, 11, 1, 0, 5).toISOString()
    expect(formatDateTime(local)).toBe('2026. 12. 1. 00:05')
  })

  it('읽을 수 없는 값은 그대로 돌려준다', () => {
    expect(formatDateTime('어제')).toBe('어제')
  })
})
