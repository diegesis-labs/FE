import { Monitor, Moon, Sun } from 'lucide-react'

import { useTheme, type Theme } from '@/shared/lib/theme'
import { Button } from '@/shared/ui/button'

const NEXT: Record<Theme, Theme> = { system: 'light', light: 'dark', dark: 'system' }
const LABEL: Record<Theme, string> = {
  system: '시스템 설정 따름',
  light: '라이트 모드',
  dark: '다크 모드',
}
/** 접근 가능한 이름. 동작이 먼저, 지금 상태가 뒤. 조각(`(으)로`)을 잇지 않고 테마마다 완성된 문장으로 둔다. */
const ACCESSIBLE_NAME: Record<Theme, string> = {
  system: '테마 바꾸기, 지금은 시스템 설정을 따릅니다',
  light: '테마 바꾸기, 지금은 라이트 모드입니다',
  dark: '테마 바꾸기, 지금은 다크 모드입니다',
}
const ICON = { system: Monitor, light: Sun, dark: Moon }

/** 누를 때마다 시스템 → 라이트 → 다크 순으로 바뀐다. */
export function ThemeToggle() {
  const { theme, setTheme } = useTheme()
  const Icon = ICON[theme]

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={() => setTheme(NEXT[theme])}
      aria-label={ACCESSIBLE_NAME[theme]}
      title={LABEL[theme]}
    >
      <Icon strokeWidth={1.5} />
    </Button>
  )
}
