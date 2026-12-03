import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router'

import { ThemeToggle } from '@/features/theme-toggle'
import { Button } from '@/shared/ui/button'

import type { Reader } from '../model/use-reader'
import { ChapterToc } from './ChapterToc'

export function ReaderTopBar({ reader }: { reader: Reader }) {
  const { book, position } = reader
  return (
    <header className="flex h-14 shrink-0 items-center gap-2 border-b px-2 md:px-6">
      {/* 좁은 화면에서는 아이콘 버튼, 넓은 화면에서는 글자가 보이는 버튼 */}
      <Button asChild variant="ghost" size="icon" className="md:w-auto md:px-3">
        <Link to="/">
          <ArrowLeft aria-hidden strokeWidth={1.5} />
          <span className="sr-only md:not-sr-only">책 목록</span>
        </Link>
      </Button>
      <h1 className="min-w-0 flex-1 truncate text-center text-sm font-normal">
        <span className="font-display text-base">{book.title}</span>
        {position && <span className="text-muted-foreground"> · {position.meta.title}</span>}
      </h1>
      <ChapterToc reader={reader} />
      <ThemeToggle />
    </header>
  )
}
