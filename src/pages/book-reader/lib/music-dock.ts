/**
 * 음악 알약의 펼침 상태 저장 (Phase 39). 처음엔 접힘이고, 사용자가 바꾼 상태를 이 브라우저에 남긴다.
 */

/** 이 기기에 펼침 상태를 저장하는 `localStorage` 키 */
export const MUSIC_DOCK_STORAGE_KEY = 'diegesis:reader-music-dock'

type DockValue = 'open' | 'closed'

/** 저장한 문자열을 읽는다. `open`일 때만 펼침이고, 없거나 망가졌으면 접힘이다 */
export function parseDockOpen(raw: string | null): boolean {
  return raw === 'open'
}

export function dockValue(open: boolean): DockValue {
  return open ? 'open' : 'closed'
}
