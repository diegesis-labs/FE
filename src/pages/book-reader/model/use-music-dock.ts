import { useState } from 'react'

import { dockValue, MUSIC_DOCK_STORAGE_KEY, parseDockOpen } from '../lib/music-dock'

function readSaved(): boolean {
  try {
    return parseDockOpen(localStorage.getItem(MUSIC_DOCK_STORAGE_KEY))
  } catch {
    // 시크릿 모드 등에서 localStorage 접근이 막힐 수 있다.
    return false
  }
}

function save(open: boolean) {
  try {
    localStorage.setItem(MUSIC_DOCK_STORAGE_KEY, dockValue(open))
  } catch {
    // 저장에 실패해도 지금 화면에는 적용된다.
  }
}

/** 음악 알약의 펼침 상태 (Phase 39). 처음엔 접힘, 누를 때마다 바꾸고 저장한다 */
export function useMusicDock() {
  const [open, setOpen] = useState(readSaved)

  const toggle = () => {
    const next = !open
    setOpen(next)
    save(next)
  }

  return { open, toggle }
}
