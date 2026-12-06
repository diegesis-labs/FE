import { cn } from 'cn'
import { ALargeSmall, Minus, Plus } from 'lucide-react'
import { useId } from 'react'

import { Button } from '@/shared/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover'

import type { PagesPerView } from '../lib/geometry'
import { FONT_SCALES } from '../lib/view-settings'
import type { Reader } from '../model/use-reader'

const PAGE_VIEWS: { value: PagesPerView; label: string }[] = [
  { value: 1, label: '한 쪽' },
  { value: 2, label: '두 쪽' },
]

/**
 * 보기 설정 버튼과 창: 쪽 보기(한 쪽 | 두 쪽), 글자 크기(다섯 단계) (Phase 30).
 * 쪽 보기는 누르는 즉시, 글자 크기는 창을 닫을 때 확정된다 (`useViewSettings`).
 * 두 쪽을 담을 수 없는 무대에서는 `두 쪽`을 고를 수 없고 이유를 보인다. 저장된 값은 그대로 둔다.
 * 창이 열린 동안에는 책을 누르거나 끌 수 없다(`modal`). 창 밖을 누르면 창만 닫히고, 그 터치로 쪽이 넘어가지 않는다.
 * 뒤에는 옅은 막을 깔아 지금 쓸 수 없다는 것을 보인다.
 */
export function ViewSettings({ reader }: { reader: Reader }) {
  const { viewSettings, canSpread } = reader
  const { settings, open, setOpen, setPagesPerView, stepFont } = viewSettings
  const id = useId()
  const atSmallest = settings.fontScale === FONT_SCALES[0]
  const atLargest = settings.fontScale === FONT_SCALES[FONT_SCALES.length - 1]

  return (
    <Popover modal open={open} onOpenChange={setOpen}>
      {/* 창 뒤의 옅은 막. 늘 그려 두고 투명도만 바꿔서 열 때 400ms, 닫을 때 200ms에 흐려진다 (디자인 시스템 5장).
          입력은 `modal`이 막으므로 막 자체는 보이기만 한다. */}
      <div
        aria-hidden
        data-state={open ? 'open' : 'closed'}
        className="pointer-events-none fixed inset-0 z-40 bg-overlay/40 transition-opacity data-[state=closed]:opacity-0 data-[state=closed]:duration-200 data-[state=closed]:ease-in data-[state=open]:opacity-100 data-[state=open]:duration-400 data-[state=open]:ease-out"
      />
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="보기 설정">
          <ALargeSmall aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-64 space-y-5"
        aria-label="보기 설정"
        // 창을 열면 고른 쪽 보기에 포커스를 둔다. 그대로 두면 DOM의 첫 칸(`한 쪽`)에 가서,
        // 두 쪽을 고른 상태에서도 고르지 않은 칸에 포커스가 있다.
        onOpenAutoFocus={(event) => {
          const checked = (event.currentTarget as HTMLElement | null)?.querySelector<HTMLElement>(
            'input[type="radio"]:checked',
          )
          if (!checked) return
          event.preventDefault()
          checked.focus()
        }}
      >
        <fieldset>
          <legend className="mb-2 text-sm font-medium">쪽 보기</legend>
          <div className="grid grid-cols-2 border border-control-border">
            {PAGE_VIEWS.map(({ value, label }) => {
              const unavailable = value === 2 && !canSpread
              return (
                <label
                  key={value}
                  className={cn(
                    'flex h-10 cursor-pointer items-center justify-center text-sm transition-colors duration-250 ease-out hover:bg-accent hover:text-accent-foreground has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:outline-2 has-focus-visible:outline-offset-2',
                    unavailable && 'cursor-default text-foreground/50 hover:bg-transparent',
                  )}
                >
                  <input
                    type="radio"
                    name={`${id}-pages`}
                    value={value}
                    checked={settings.pagesPerView === value}
                    aria-disabled={unavailable || undefined}
                    aria-describedby={unavailable ? `${id}-narrow` : undefined}
                    onChange={() => {
                      if (!unavailable) setPagesPerView(value)
                    }}
                    className="sr-only"
                  />
                  {label}
                </label>
              )
            })}
          </div>
          {!canSpread && (
            <p id={`${id}-narrow`} className="mt-2 text-xs text-muted-foreground">
              화면이 좁아 두 쪽으로 볼 수 없습니다.
            </p>
          )}
        </fieldset>
        <div role="group" aria-labelledby={`${id}-font`}>
          <p id={`${id}-font`} className="mb-2 text-sm font-medium">
            글자 크기
          </p>
          <div className="flex items-center justify-between border border-control-border">
            <Button
              variant="ghost"
              size="icon"
              aria-label="글자 작게"
              aria-disabled={atSmallest}
              onClick={() => {
                if (!atSmallest) stepFont(-1)
              }}
            >
              <Minus aria-hidden />
            </Button>
            <output aria-live="polite" className="font-typewriter text-sm">
              <span className="sr-only">글자 크기 </span>
              {settings.fontScale * 100}%
            </output>
            <Button
              variant="ghost"
              size="icon"
              aria-label="글자 크게"
              aria-disabled={atLargest}
              onClick={() => {
                if (!atLargest) stepFont(1)
              }}
            >
              <Plus aria-hidden />
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}
