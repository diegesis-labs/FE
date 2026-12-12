import { describe, expect, it } from 'vitest'

import { readSpotifyResult } from './result'

describe('readSpotifyResult', () => {
  it('connected·not_registered·failed는 그대로 안내 종류다', () => {
    expect(readSpotifyResult('connected')).toBe('connected')
    expect(readSpotifyResult('not_registered')).toBe('not_registered')
    expect(readSpotifyResult('failed')).toBe('failed')
  })

  it('denied(사용자가 거절함)·모르는 값·없음은 안내하지 않는다', () => {
    expect(readSpotifyResult('denied')).toBeNull()
    expect(readSpotifyResult('CONNECTED')).toBeNull()
    expect(readSpotifyResult('')).toBeNull()
    expect(readSpotifyResult(null)).toBeNull()
  })
})
