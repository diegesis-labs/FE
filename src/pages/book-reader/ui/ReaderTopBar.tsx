import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router'

import { ThemeToggle } from '@/features/theme-toggle'
import { Button } from '@/shared/ui/button'

import type { Reader } from '../model/use-reader'
import { ChapterToc } from './ChapterToc'
import { ViewSettings } from './ViewSettings'

export function ReaderTopBar({ reader }: { reader: Reader }) {
  const { book, position } = reader
  return (
    // 양쪽 칸을 같은 너비(1fr)로 두어 제목이 화면 가운데에 온다. 제목이 길면 양쪽은 버튼 너비까지 줄고 제목은 말줄임.
    <header className="grid h-14 shrink-0 grid-cols-[1fr_minmax(0,auto)_1fr] items-center gap-2 border-b px-2 md:px-6">
      <div className="flex justify-start">
        {/* 좁은 화면에서는 아이콘 버튼, 넓은 화면에서는 글자가 보이는 버튼 */}
        <Button asChild variant="ghost" size="icon" className="md:w-auto md:px-3">
          <Link to="/">
            <ArrowLeft aria-hidden />
            <span className="sr-only md:not-sr-only">책 목록</span>
          </Link>
        </Button>
      </div>
      <h1 className="min-w-0 truncate text-center text-sm font-normal">
        <span className="font-display text-base">{book.title}</span>
        {position && <span className="text-muted-foreground"> · {position.meta.title}</span>}
      </h1>
      <div className="flex justify-end gap-2">
        <ViewSettings reader={reader} />
        <ChapterToc reader={reader} />
        <ThemeToggle />
      </div>
    </header>
  )
}
