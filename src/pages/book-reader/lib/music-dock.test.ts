import { describe, expect, it } from 'vitest'

import { dockValue, MUSIC_DOCK_STORAGE_KEY, parseDockOpen } from './music-dock'

describe('음악 알약 저장 값 (Phase 39)', () => {
  it('저장 키는 리더 설정과 같은 이름 규칙이다', () => {
    expect(MUSIC_DOCK_STORAGE_KEY).toBe('diegesis:reader-music-dock')
  })

  it('open이면 펼침, 그 밖(없음, 망가짐, closed)은 접힘이다', () => {
    expect(parseDockOpen('open')).toBe(true)
    expect(parseDockOpen('closed')).toBe(false)
    expect(parseDockOpen(null)).toBe(false)
    expect(parseDockOpen('true')).toBe(false)
    expect(parseDockOpen('')).toBe(false)
  })

  it('펼침 상태를 저장할 문자열로 바꾼다', () => {
    expect(dockValue(true)).toBe('open')
    expect(dockValue(false)).toBe('closed')
    expect(parseDockOpen(dockValue(true))).toBe(true)
    expect(parseDockOpen(dockValue(false))).toBe(false)
  })
})
