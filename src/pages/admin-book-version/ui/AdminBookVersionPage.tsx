import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router'

import {
  adminBookDetailQuery,
  type AdminBookVersionDetail,
  adminBookVersionQuery,
} from '@/entities/book'
import { adminRoutes } from '@/shared/config'
import { useDocumentTitle } from '@/shared/lib/dom'
import { formatDateTime } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'
import { ErrorState } from '@/shared/ui/error-state'
import { PageTrail } from '@/shared/ui/page-trail'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table'

/** 버전 하나에 저장된 것의 요약 (BE docs/API.md 4.11절) */
export function AdminBookVersionPage() {
  const params = useParams()
  const bookId = params.bookId ?? ''
  const versionNo = Number(params.versionNo)
  // 위치 표시의 책 제목만 쓴다. 버전 목록에서 왔으면 이미 받아 둔 값이다.
  const book = useQuery(adminBookDetailQuery(bookId))
  const version = useQuery(adminBookVersionQuery(bookId, versionNo))
  const bookTitle = book.data?.title ?? bookId
  const heading = `버전 ${params.versionNo ?? ''}`
  useDocumentTitle(`${bookTitle} ${heading} · 관리자`)

  return (
    <div className="space-y-10">
      <div className="space-y-4">
        <PageTrail
          items={[
            { label: '관리자', to: adminRoutes.home },
            { label: bookTitle, to: adminRoutes.book(bookId) },
            { label: heading },
          ]}
        />
        <h1 className="font-display text-3xl leading-tight md:text-4xl">{heading}</h1>
      </div>

      {version.isPending ? (
        <p aria-busy="true">버전 정보를 불러오는 중입니다.</p>
      ) : version.isError ? (
        <ErrorState
          error={version.error}
          titles={{
            notFound: '이 버전을 찾을 수 없습니다',
            failed: '버전 정보를 불러오지 못했습니다',
          }}
          onRetry={() => void version.refetch()}
          action={
            <Button asChild variant="link">
              <Link to={adminRoutes.book(bookId)}>버전 목록으로</Link>
            </Button>
          }
        />
      ) : (
        <VersionContent version={version.data} />
      )}
    </div>
  )
}

function VersionContent({ version }: { version: AdminBookVersionDetail }) {
  const emptyChapters = version.chapters.filter((c) => c.scene_count === 0).length

  return (
    <>
      <section className="space-y-3">
        <p>
          {version.is_current ? (
            <span className="font-medium text-brand-ink">독자에게 보이는 최신 버전입니다.</span>
          ) : (
            <span className="text-muted-foreground">
              옛 버전입니다. 독자에게는 보이지 않습니다.
            </span>
          )}{' '}
          <span className="text-muted-foreground tabular-nums">
            <time dateTime={version.created_at}>{formatDateTime(version.created_at)}</time>에
            적재했습니다.
          </span>
        </p>
        <dl className="flex flex-wrap gap-x-10 gap-y-3">
          <Count label="챕터" value={version.chapter_count} />
          <Count label="문장" value={version.sentence_count} />
          <Count label="장면" value={version.scene_count} />
        </dl>
      </section>

      <section aria-labelledby="models-title" className="space-y-4">
        <h2 id="models-title" className="font-display text-xl">
          장면 벡터
        </h2>
        {version.embedding_models.length === 0 ? (
          <p className="font-medium text-destructive">벡터가 저장된 임베딩 모델이 없습니다.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>임베딩 모델</TableHead>
                <TableHead className="text-end">차원</TableHead>
                <TableHead>벡터가 있는 장면</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {version.embedding_models.map((model) => {
                const missing = version.scene_count - model.scene_count
                return (
                  <TableRow key={model.name}>
                    <TableCell className="font-medium wrap-anywhere">{model.name}</TableCell>
                    <TableCell className="text-end tabular-nums">{model.dim}</TableCell>
                    <TableCell className="tabular-nums">
                      {missing === 0 ? (
                        `${model.scene_count}개 (모든 장면)`
                      ) : (
                        <span className="font-medium text-destructive">
                          {model.scene_count}개 · 장면 {version.scene_count}개와 다릅니다
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        )}
      </section>

      <section aria-labelledby="chapters-title" className="space-y-4">
        <div className="space-y-2">
          <h2 id="chapters-title" className="font-display text-xl">
            챕터
          </h2>
          <p className="text-sm text-muted-foreground">
            장면 수는 그 챕터에 한 문장이라도 걸친 장면의 수입니다. 챕터 경계를 넘는 장면은 두
            챕터에서 모두 세므로, 더하면 위의 장면 수보다 클 수 있습니다.
          </p>
          {emptyChapters > 0 && (
            <p className="font-medium text-destructive">
              장면이 하나도 없는 챕터가 {emptyChapters}개 있습니다.
            </p>
          )}
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="text-end">번호</TableHead>
              <TableHead>제목</TableHead>
              <TableHead>문장</TableHead>
              <TableHead className="text-end">장면</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {version.chapters.map((c) => (
              <TableRow key={c.chapter_no}>
                <TableCell className="text-end tabular-nums">{c.chapter_no}</TableCell>
                <TableCell className="min-w-32">
                  <Link
                    to={adminRoutes.chapter(version.book_id, version.version_no, c.chapter_no)}
                    className="font-medium"
                  >
                    {c.title}
                  </Link>
                </TableCell>
                <TableCell className="whitespace-nowrap tabular-nums">
                  {c.first_sentence_idx}–{c.last_sentence_idx} ·{' '}
                  {c.last_sentence_idx - c.first_sentence_idx + 1}개
                </TableCell>
                <TableCell className="text-end whitespace-nowrap tabular-nums">
                  {c.scene_count === 0 ? (
                    <span className="font-medium text-destructive">0 · 장면 없음</span>
                  ) : (
                    c.scene_count
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>
    </>
  )
}

function Count({ label, value }: { label: string; value: number }) {
  return (
    <div className="space-y-1">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-display text-2xl tabular-nums">{value.toLocaleString('ko-KR')}</dd>
    </div>
  )
}
