import { useDocumentTitle } from '@/shared/lib/dom'

import { BundleUploader } from './BundleUploader'
import { LoadedBookList } from './LoadedBookList'

/** 관리자 첫 화면. 관리자인지는 app의 AdminLayout이 먼저 확인한다 */
export function AdminPage() {
  useDocumentTitle('관리자')
  return (
    <div className="space-y-15 md:space-y-24">
      <div className="max-w-165 space-y-10">
        <h1 className="font-display text-3xl leading-tight md:text-4xl">관리자</h1>
        <BundleUploader />
      </div>
      <LoadedBookList />
    </div>
  )
}
