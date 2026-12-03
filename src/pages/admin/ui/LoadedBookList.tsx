import { useQuery } from '@tanstack/react-query'
import { useId } from 'react'
import { Link } from 'react-router'

import { adminBookListQuery } from '@/entities/book'
import { adminRoutes } from '@/shared/config'
import { formatDateTime } from '@/shared/lib/format'
import { ErrorState } from '@/shared/ui/error-state'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table'

/** 적재된 책의 목록 (BE docs/API.md 4.11절). 처음 적재한 순서대로 BE가 준다 */
export function LoadedBookList() {
  const id = useId()
  const books = useQuery(adminBookListQuery())

  return (
    <section aria-labelledby={`${id}-title`} className="space-y-6">
      <div className="space-y-2">
        <h2 id={`${id}-title`} className="font-display text-xl">
          적재된 책
        </h2>
        <p className="text-muted-foreground">
          책을 고르면 버전마다 저장된 본문과 장면을 볼 수 있습니다.
        </p>
      </div>

      {books.isPending ? (
        <p role="status">적재된 책을 불러오는 중입니다.</p>
      ) : books.isError ? (
        <ErrorState
          error={books.error}
          titles={{ failed: '적재된 책 목록을 불러오지 못했습니다' }}
          onRetry={() => void books.refetch()}
        />
      ) : books.data.length === 0 ? (
        <p className="bg-muted p-6 text-muted-foreground">
          아직 적재된 책이 없습니다. 위에서 묶음을 올리면 여기에 보입니다.
        </p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>책</TableHead>
              <TableHead>저자</TableHead>
              <TableHead className="text-end">최신 버전</TableHead>
              <TableHead className="text-end">버전 수</TableHead>
              <TableHead>마지막 적재</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {books.data.map((book) => (
              <TableRow key={book.id}>
                <TableCell className="min-w-40">
                  <Link to={adminRoutes.book(book.id)} className="font-medium">
                    {book.title}
                  </Link>
                  <p className="text-xs wrap-anywhere text-muted-foreground">{book.id}</p>
                </TableCell>
                <TableCell>
                  {book.author ?? <span className="text-muted-foreground">없음</span>}
                </TableCell>
                <TableCell className="text-end tabular-nums">{book.current_version_no}</TableCell>
                <TableCell className="text-end tabular-nums">{book.version_count}</TableCell>
                <TableCell className="whitespace-nowrap tabular-nums">
                  <time dateTime={book.updated_at}>{formatDateTime(book.updated_at)}</time>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </section>
  )
}
