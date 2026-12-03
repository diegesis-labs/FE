import { useQuery } from '@tanstack/react-query'
import { Link, Outlet } from 'react-router'

import { meQuery } from '@/entities/user'
import { useDocumentTitle } from '@/shared/lib/dom'
import { Button } from '@/shared/ui/button'
import { ErrorState } from '@/shared/ui/error-state'

/**
 * `/admin` 아래 모든 화면의 관문. 관리자일 때만 화면을 그리므로, 아니면 관리자 API를 부르지 않는다.
 * 화면의 확인일 뿐이고 최종 권한은 BE가 검사한다 (403 `ADMIN_ONLY`).
 */
export function AdminLayout() {
  const me = useQuery(meQuery())
  // 다시 불러오다가 실패해도 이미 받은 역할이 있으면 보던 화면을 지우지 않는다.
  if (me.data?.role === 'admin') return <Outlet />

  return (
    <AdminGate>
      {me.data ? (
        <AdminOnly />
      ) : me.isError ? (
        <ErrorState
          error={me.error}
          titles={{ failed: '내 정보를 불러오지 못했습니다' }}
          onRetry={() => void me.refetch()}
        />
      ) : (
        <p aria-busy="true">내 정보를 불러오는 중입니다.</p>
      )}
    </AdminGate>
  )
}

function AdminGate({ children }: { children: React.ReactNode }) {
  useDocumentTitle('관리자')
  return (
    <div className="max-w-165 space-y-10">
      <h1 className="font-display text-3xl leading-tight md:text-4xl">관리자</h1>
      {children}
    </div>
  )
}

function AdminOnly() {
  return (
    <div className="space-y-4 bg-muted p-6">
      <div className="space-y-1">
        <p className="font-medium">관리자만 쓸 수 있습니다</p>
        <p className="text-muted-foreground">관리자 계정으로 로그인해야 쓸 수 있습니다.</p>
      </div>
      <Button asChild variant="outline">
        <Link to="/">책 목록으로</Link>
      </Button>
    </div>
  )
}
