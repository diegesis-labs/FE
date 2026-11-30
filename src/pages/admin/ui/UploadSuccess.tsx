import { Link } from 'react-router'

import { Button } from '@/shared/ui/button'

import { fileLabel, ignoredFieldsToText } from '../model/bundle-issues'
import type { BundleUploadResponse } from '../model/types'
import { CopyButton } from './CopyButton'

export function UploadSuccess({ result }: { result: BundleUploadResponse }) {
  const { book, ignored_fields: ignoredFields } = result

  return (
    <div className="space-y-6 bg-accent p-6 text-accent-foreground">
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        <dt>책 ID</dt>
        <dd className="font-medium wrap-anywhere">{book.id}</dd>
        <dt>버전</dt>
        <dd className="font-medium">{book.version_no}</dd>
      </dl>
      {book.version_no === 1 && <p>기존 책을 고치려던 것이라면 묶음의 book.id를 확인해 주세요.</p>}
      <Button asChild variant="outline">
        <Link to={`/books/${encodeURIComponent(book.id)}`}>책 열기</Link>
      </Button>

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
          <CopyButton text={ignoredFieldsToText(ignoredFields)}>목록 복사</CopyButton>
        </section>
      )}
    </div>
  )
}
