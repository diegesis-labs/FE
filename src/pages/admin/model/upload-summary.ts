import type { MusicBundleResult } from './types'

/** 음악 묶음의 성공 화면에 보일 곡의 수. 나머지는 적재된 음악의 최근 순으로 안내한다 */
export const MUSIC_PREVIEW_LIMIT = 20

/** 음악 묶음 적재의 요약. `tracks`는 곡 ID 오름차순이고 길이는 `track_count`와 같다 (4.9절) */
export function musicUploadSummary(music: MusicBundleResult) {
  return {
    shownTracks: music.tracks.slice(0, MUSIC_PREVIEW_LIMIT),
    hiddenCount: Math.max(0, music.tracks.length - MUSIC_PREVIEW_LIMIT),
    /** 이미 적재된 곡에 새 버전이 쌓인 수 */
    updatedCount: music.track_count - music.new_track_count,
  }
}
