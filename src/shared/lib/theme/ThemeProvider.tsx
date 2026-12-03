import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'

import { THEME_STORAGE_KEY, ThemeContext, type ResolvedTheme, type Theme } from './theme-context'

const DARK_QUERY = '(prefers-color-scheme: dark)'

function readStoredTheme(): Theme {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY)
    if (stored === 'light' || stored === 'dark' || stored === 'system') return stored
  } catch {
    // 시크릿 모드 등에서 localStorage 접근이 막힐 수 있다.
  }
  return 'system'
}

function getSystemTheme(): ResolvedTheme {
  return window.matchMedia(DARK_QUERY).matches ? 'dark' : 'light'
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(readStoredTheme)
  const [systemTheme, setSystemTheme] = useState<ResolvedTheme>(getSystemTheme)

  // OS 테마가 바뀌면 따라간다.
  useEffect(() => {
    const media = window.matchMedia(DARK_QUERY)
    const onChange = () => setSystemTheme(media.matches ? 'dark' : 'light')
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])

  const resolvedTheme = theme === 'system' ? systemTheme : theme

  // 테마를 바꾸는 순간에만 전환을 끈다. 켜 두면 요소마다 색 전환(250ms)이 따로 돌아 잠깐 두 테마가 섞여 보인다.
  // 새 색을 전환 없이 한 번 계산하게 한 뒤 다음 프레임에 되돌린다. 계산된 값이 바뀌지 않으면 전환도 생기지 않는다.
  useEffect(() => {
    const root = document.documentElement
    const dark = resolvedTheme === 'dark'
    // 첫 화면은 index.html의 스크립트가 이미 맞춰 두었다.
    if (root.classList.contains('dark') === dark) return
    const pause = document.createElement('style')
    pause.textContent = '*, *::before, *::after { transition: none !important; }'
    document.head.appendChild(pause)
    root.classList.toggle('dark', dark)
    void getComputedStyle(document.body).backgroundColor
    const frame = requestAnimationFrame(() => pause.remove())
    return () => {
      cancelAnimationFrame(frame)
      pause.remove()
    }
  }, [resolvedTheme])

  const setTheme = useCallback((next: Theme) => {
    setThemeState(next)
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next)
    } catch {
      // 저장에 실패해도 현재 화면에는 적용된다.
    }
  }, [])

  const value = useMemo(
    () => ({ theme, resolvedTheme, setTheme }),
    [theme, resolvedTheme, setTheme],
  )

  return <ThemeContext value={value}>{children}</ThemeContext>
}
