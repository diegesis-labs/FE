import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef } from 'react'

import { BookCard, BookCardSkeleton, bookListQuery } from '@/entities/book'
import { getSpotifyToken, spotifyTokenQuery } from '@/entities/spotify'
import { SpotifyResultNotice } from '@/features/spotify-connect'
import { useDocumentTitle } from '@/shared/lib/dom'
import { prepareSpotifyDevice, usePreloadSpotifySdk } from '@/shared/lib/spotify'
import { ErrorState } from '@/shared/ui/error-state'

const GRID = 'grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 md:gap-x-6 lg:grid-cols-4'
const SKELETON_COUNT = 8

export function BookListPage() {
  useDocumentTitle('오늘 읽을 책')
  const headingRef = useRef<HTMLHeadingElement>(null)
  return (
    <section className="space-y-10 md:space-y-15">
      <header className="space-y-2">
        <p className="text-xs font-medium text-brand-ink">서재</p>
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="font-display text-3xl leading-tight md:text-4xl"
        >
          오늘 읽을 책
        </h1>
        <p className="text-muted-foreground">읽고 싶은 책을 고르면 바로 펼쳐집니다.</p>
      </header>
      {/* 안내를 닫으면 포커스를 제목으로 옮긴다. 누른 닫기 버튼이 사라져 포커스를 잃지 않게. */}
      <SpotifyResultNotice onClosed={() => headingRef.current?.focus()} />
      <BookList />
    </section>
  )
}

function BookList() {
  const books = useQuery(bookListQuery())
  const client = useQueryClient()
  // Spotify를 연결했으면 SDK를 미리 받아 두고, 책을 누르는 순간 재생 기기를 만든다. 리더가 이어받는다 (Phase 37).
  const spotifyConnected = useQuery(spotifyTokenQuery()).data != null
  usePreloadSpotifySdk(spotifyConnected)
  const prepareSpotify = () => {
    if (!spotifyConnected) return
    prepareSpotifyDevice(() => getSpotifyToken(client).then((value) => value?.access_token ?? null))
  }

  if (books.isPending) {
    return (
      <div>
        <p role="status" className="sr-only">
          책 목록을 불러오는 중입니다.
        </p>
        <div className={GRID}>
          {Array.from({ length: SKELETON_COUNT }, (_, i) => (
            <BookCardSkeleton key={i} />
          ))}
        </div>
      </div>
    )
  }

  if (books.isError) {
    return (
      <ErrorState
        error={books.error}
        titles={{ notFound: '책 목록을 찾을 수 없습니다', failed: '책 목록을 불러오지 못했습니다' }}
        onRetry={() => void books.refetch()}
      />
    )
  }

  if (books.data.length === 0) {
    return (
      <p className="bg-muted p-6 text-muted-foreground">
        아직 읽을 수 있는 책이 없습니다. 책이 준비되면 여기에 보입니다.
      </p>
    )
  }

  return (
    <ul className={GRID}>
      {books.data.map((book) => (
        <li key={book.id}>
          <BookCard
            book={book}
            to={`/books/${encodeURIComponent(book.id)}`}
            onClick={prepareSpotify}
          />
        </li>
      ))}
    </ul>
  )
}
