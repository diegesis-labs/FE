import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router'

import { type AdminBookDetail, adminBookDetailQuery } from '@/entities/book'
import { adminRoutes } from '@/shared/config'
import { useDocumentTitle } from '@/shared/lib/dom'
import { formatDateTime } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'
import { ErrorState } from '@/shared/ui/error-state'
import { PageTrail } from '@/shared/ui/page-trail'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table'

/** 적재된 책 한 권의 정보와 버전 목록 (BE docs/API.md 4.11절) */
export function AdminBookPage() {
  const { bookId = '' } = useParams()
  const book = useQuery(adminBookDetailQuery(bookId))
  const title = book.data?.title ?? bookId
  useDocumentTitle(`${title} · 관리자`)

  return (
    <div className="space-y-10">
      <div className="space-y-4">
        <PageTrail items={[{ label: '관리자', to: adminRoutes.home }, { label: title }]} />
        <h1 className="font-display text-3xl leading-tight wrap-anywhere md:text-4xl">{title}</h1>
      </div>

      {book.isPending ? (
        <p aria-busy="true">책 정보를 불러오는 중입니다.</p>
      ) : book.isError ? (
        <ErrorState
          error={book.error}
          titles={{ notFound: '책을 찾을 수 없습니다', failed: '책 정보를 불러오지 못했습니다' }}
          onRetry={() => void book.refetch()}
          action={
            <Button asChild variant="link">
              <Link to={adminRoutes.home}>적재된 책 목록으로</Link>
            </Button>
          }
        />
      ) : (
        <BookContent book={book.data} />
      )}
    </div>
  )
}

function BookContent({ book }: { book: AdminBookDetail }) {
  return (
    <>
      <section className="space-y-3">
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1">
          <dt className="text-muted-foreground">책 ID</dt>
          <dd className="wrap-anywhere">{book.id}</dd>
          <dt className="text-muted-foreground">저자</dt>
          <dd>{book.author ?? <span className="text-muted-foreground">없음</span>}</dd>
          <dt className="text-muted-foreground">언어</dt>
          <dd>{book.language}</dd>
          <dt className="text-muted-foreground">처음 적재</dt>
          <dd className="tabular-nums">
            <time dateTime={book.created_at}>{formatDateTime(book.created_at)}</time>
          </dd>
          <dt className="text-muted-foreground">마지막 적재</dt>
          <dd className="tabular-nums">
            <time dateTime={book.updated_at}>{formatDateTime(book.updated_at)}</time>
          </dd>
        </dl>
        <p className="text-sm text-muted-foreground">
          제목, 저자, 언어는 마지막으로 적재한 값입니다. 옛 버전을 볼 때도 같습니다.
        </p>
      </section>

      <section aria-labelledby="versions-title" className="space-y-4">
        <h2 id="versions-title" className="font-display text-xl">
          버전
        </h2>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>버전</TableHead>
              <TableHead>독자에게</TableHead>
              <TableHead>적재한 시각</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {book.versions.map((v) => (
              <TableRow key={v.version_no}>
                <TableCell>
                  <Link to={adminRoutes.version(book.id, v.version_no)} className="font-medium">
                    버전 {v.version_no}
                  </Link>
                </TableCell>
                <TableCell>
                  {v.is_current ? (
                    <span className="font-medium text-brand-ink">보임 (최신)</span>
                  ) : (
                    <span className="text-muted-foreground">보이지 않음</span>
                  )}
                </TableCell>
                <TableCell className="whitespace-nowrap tabular-nums">
                  <time dateTime={v.created_at}>{formatDateTime(v.created_at)}</time>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>
    </>
  )
}
