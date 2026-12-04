import { describe, expect, it } from 'vitest'

import { MUSIC_PREVIEW_LIMIT, musicUploadSummary } from './upload-summary'

const tracks = (count: number) =>
  Array.from({ length: count }, (_, i) => ({
    id: `track_${String(i).padStart(7, '0')}`,
    version_no: 1,
  }))

const music = (count: number, newCount: number) => ({
  track_count: count,
  new_track_count: newCount,
  segment_count: count * 5,
  tracks: tracks(count),
})

describe('musicUploadSummary', () => {
  it('성공 화면에는 앞의 20곡까지 보인다', () => {
    expect(MUSIC_PREVIEW_LIMIT).toBe(20)
  })

  it('20곡 이하면 모두 보이고 남은 곡이 없다', () => {
    const summary = musicUploadSummary(music(2, 1))
    expect(summary.shownTracks).toHaveLength(2)
    expect(summary.hiddenCount).toBe(0)
  })

  it('20곡을 넘으면 앞의 20곡과 남은 곡의 수', () => {
    const summary = musicUploadSummary(music(23, 23))
    expect(summary.shownTracks).toEqual(tracks(23).slice(0, 20))
    expect(summary.hiddenCount).toBe(3)
  })

  it('기존 곡의 새 버전 수는 곡 수에서 새 곡 수를 뺀 값이다', () => {
    expect(musicUploadSummary(music(5, 2)).updatedCount).toBe(3)
    expect(musicUploadSummary(music(5, 0)).updatedCount).toBe(5)
  })
})
