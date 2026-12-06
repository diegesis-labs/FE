import { useState } from 'react'

import { useMediaQuery } from '@/shared/lib/dom'

import type { PagesPerView } from '../lib/geometry'
import {
  defaultViewSettings,
  DESKTOP_QUERY,
  parseViewSettings,
  stepFontScale,
  VIEW_SETTINGS_STORAGE_KEY,
  type FontScale,
  type ViewSettings,
} from '../lib/view-settings'

function readSaved(): ViewSettings | null {
  try {
    return parseViewSettings(localStorage.getItem(VIEW_SETTINGS_STORAGE_KEY))
  } catch {
    // 시크릿 모드 등에서 localStorage 접근이 막힐 수 있다.
    return null
  }
}

function save(settings: ViewSettings) {
  try {
    localStorage.setItem(VIEW_SETTINGS_STORAGE_KEY, JSON.stringify(settings))
  } catch {
    // 저장에 실패해도 지금 화면에는 적용된다.
  }
}

/**
 * 리더 보기 설정(쪽 보기, 글자 크기)과 "설정 확정" 수 (Phase 30).
 * - 처음 값: 이 기기에 저장한 값. 없으면(첫 방문) 그때 창이 데스크톱 크기인지로 정하고 바로 저장한다.
 *   그 뒤로는 창 크기로 다시 정하지 않는다 (2026-12-03 회의 D1).
 * - `settingsCommit`: 설정이 확정될 때마다 1씩 오른다. 위치 알림 phase가 이 값이 바뀌면 다음 화면의 곡을 다시 받는다.
 *   쪽 보기는 누른 순간, 글자 크기는 보기 설정 창이 닫힐 때(열 때와 크기가 다를 때만) 확정한다 (D3, D4).
 */
export function useViewSettings() {
  const desktop = useMediaQuery(DESKTOP_QUERY)
  const [settings, setSettings] = useState<ViewSettings>(() => {
    const saved = readSaved()
    if (saved) return saved
    const initial = defaultViewSettings(desktop)
    save(initial)
    return initial
  })
  const [settingsCommit, setSettingsCommit] = useState(0)
  /** 창을 열 때의 글자 크기. 창이 닫혀 있으면 null */
  const [openedFontScale, setOpenedFontScale] = useState<FontScale | null>(null)

  const update = (next: ViewSettings) => {
    setSettings(next)
    save(next)
  }

  const setPagesPerView = (pagesPerView: PagesPerView) => {
    if (pagesPerView === settings.pagesPerView) return
    update({ ...settings, pagesPerView })
    setSettingsCommit((n) => n + 1)
  }

  const stepFont = (dir: 1 | -1) => {
    const fontScale = stepFontScale(settings.fontScale, dir)
    if (fontScale !== settings.fontScale) update({ ...settings, fontScale })
  }

  const setOpen = (open: boolean) => {
    if (open) {
      setOpenedFontScale(settings.fontScale)
      return
    }
    if (openedFontScale !== null && openedFontScale !== settings.fontScale) {
      setSettingsCommit((n) => n + 1)
    }
    setOpenedFontScale(null)
  }

  return {
    settings,
    settingsCommit,
    open: openedFontScale !== null,
    setOpen,
    setPagesPerView,
    stepFont,
  }
}

export type ViewSettingsState = ReturnType<typeof useViewSettings>
