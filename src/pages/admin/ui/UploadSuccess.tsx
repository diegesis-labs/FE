import { Link } from 'react-router'

import { adminRoutes } from '@/shared/config'
import { Button } from '@/shared/ui/button'

import { fileLabel, ignoredFieldsToText, normalizedEmbeddingsToText } from '../model/bundle-issues'
import type { BookBundleResult, BundleUploadResponse, MusicBundleResult } from '../model/types'
import { musicUploadSummary } from '../model/upload-summary'
import { CopyButton } from './CopyButton'

export function UploadSuccess({ result }: { result: BundleUploadResponse }) {
  const { ignored_fields: ignoredFields, normalized_embeddings: normalized } = result
  const normalizedCount = normalized.reduce((sum, { count }) => sum + count, 0)

  return (
    <div className="space-y-6 bg-accent p-6 text-accent-foreground">
      {result.bundle_type === 'music' ? (
        <MusicResult music={result.music} />
      ) : (
        <BookResult book={result.book} />
      )}

      {ignoredFields.length > 0 && (
        <section className="space-y-3 border-t pt-6">
          <h3 className="font-medium">
            규격에 없어 저장하지 않은 필드가 {ignoredFields.length}개 있습니다
          </h3>
          <p>이름을 잘못 적은 필드가 없는지 확인해 주세요.</p>
          <ul className="space-y-1">
            {ignoredFields.map(({ file, field }) => (
              <li key={`${file}:${field}`} className="wrap-anywhere">
                {fileLabel(file)} · <span className="font-medium">{field}</span>
              </li>
            ))}
          </ul>
          <CopyButton text={ignoredFieldsToText(ignoredFields)}>필드 목록 복사</CopyButton>
        </section>
      )}

      {normalized.length > 0 && (
        <section className="space-y-3 border-t pt-6">
          <h3 className="font-medium">정규화해서 저장한 벡터가 {normalizedCount}개 있습니다</h3>
          <p>
            길이가 1이 아니어서 BE가 정규화했습니다. 적재는 끝났으니 다시 올리지 않아도 됩니다. 다음
            묶음부터는 정규화한 벡터를 넣어 주세요.
          </p>
          <ul className="space-y-1">
            {normalized.map(({ file, count }) => (
              <li key={file} className="wrap-anywhere">
                {fileLabel(file)} · <span className="font-medium whitespace-nowrap">{count}개</span>
              </li>
            ))}
          </ul>
          <CopyButton text={normalizedEmbeddingsToText(normalized)}>벡터 목록 복사</CopyButton>
        </section>
      )}
    </div>
  )
}

function BookResult({ book }: { book: BookBundleResult }) {
  return (
    <>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        <dt>책 ID</dt>
        <dd className="font-medium wrap-anywhere">{book.id}</dd>
        <dt>버전</dt>
        <dd className="font-medium">{book.version_no}</dd>
      </dl>
      {book.version_no === 1 && <p>기존 책을 고치려던 것이라면 묶음의 book.id를 확인해 주세요.</p>}
      <div className="flex flex-wrap gap-3">
        <Button asChild variant="outline">
          <Link to={`/books/${encodeURIComponent(book.id)}`}>책 열기</Link>
        </Button>
        <Button asChild variant="outline">
          <Link to={adminRoutes.version(book.id, book.version_no)}>적재 내용 보기</Link>
        </Button>
      </div>
    </>
  )
}

function MusicResult({ music }: { music: MusicBundleResult }) {
  const { shownTracks, hiddenCount, updatedCount } = musicUploadSummary(music)

  return (
    <>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        <dt>적재한 곡</dt>
        <dd className="font-medium tabular-nums">{music.track_count}개</dd>
        <dt>새 곡</dt>
        <dd className="font-medium tabular-nums">{music.new_track_count}개</dd>
        <dt>기존 곡의 새 버전</dt>
        <dd className="font-medium tabular-nums">{updatedCount}개</dd>
        <dt>저장한 구간</dt>
        <dd className="font-medium tabular-nums">{music.segment_count}개</dd>
      </dl>
      {music.new_track_count === 0 && music.track_count > 0 && (
        <p>모두 기존 곡의 새 버전입니다. 새 곡을 올리려던 것이라면 묶음의 곡 ID를 확인해 주세요.</p>
      )}

      {shownTracks.length > 0 && (
        <section className="space-y-3">
          <h3 className="font-medium">적재한 곡</h3>
          <ul className="space-y-1">
            {shownTracks.map(({ id, version_no: versionNo }) => (
              <li key={id} className="wrap-anywhere">
                <Link to={adminRoutes.trackVersion(id, versionNo)}>{id}</Link>
                <span className="text-muted-foreground"> · 버전 {versionNo}</span>
              </li>
            ))}
          </ul>
          {hiddenCount > 0 && (
            <p>나머지 {hiddenCount}곡은 적재된 음악에서 최근 순으로 볼 수 있습니다.</p>
          )}
        </section>
      )}
      <div className="flex flex-wrap gap-3">
        <Button asChild variant="outline">
          <Link to={adminRoutes.tracks('?sort=recent')}>적재된 음악 보기</Link>
        </Button>
      </div>
    </>
  )
}
