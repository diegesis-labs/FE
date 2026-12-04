import { Link } from 'react-router'

import { adminRoutes } from '@/shared/config'
import { useDocumentTitle } from '@/shared/lib/dom'
import { Button } from '@/shared/ui/button'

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
      <section aria-labelledby="loaded-music-title" className="space-y-6">
        <div className="space-y-2">
          <h2 id="loaded-music-title" className="font-display text-xl">
            적재된 음악
          </h2>
          <p className="text-muted-foreground">
            곡을 찾아 버전마다 저장된 구간을 보고 들어 볼 수 있습니다.
          </p>
        </div>
        <Button asChild variant="outline">
          <Link to={adminRoutes.tracks()}>적재된 음악 보기</Link>
        </Button>
      </section>
    </div>
  )
}
