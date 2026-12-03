import { Link } from 'react-router'

import { useDocumentTitle } from '@/shared/lib/dom'
import { Button } from '@/shared/ui/button'

export function NotFoundPage() {
  useDocumentTitle('페이지를 찾을 수 없습니다')
  return (
    <section className="space-y-4 text-center">
      <h1 className="font-display text-3xl leading-tight md:text-4xl">페이지를 찾을 수 없습니다</h1>
      <Button asChild variant="outline">
        <Link to="/">책 목록으로</Link>
      </Button>
    </section>
  )
}
