import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'

import { meQuery } from '@/entities/user'
import { LogoutButton } from '@/features/logout'
import { SpotifyMenu } from '@/features/spotify-connect'
import { ThemeToggle } from '@/features/theme-toggle'
import { Button } from '@/shared/ui/button'

export function Header() {
  const me = useQuery(meQuery())

  return (
    <header className="border-b">
      <div className="mx-auto flex h-14 max-w-300 items-center justify-between px-4 md:px-10">
        {/* 공식 워드마크 (Phase 32). 테마에 맞는 한 장만 보인다. 숨긴 쪽은 display: none이라 이름이 한 번만 읽힌다. */}
        <Link to="/" className="no-underline">
          <img
            src="/wordmark-light.webp"
            alt="Diegesis"
            width={505}
            height={192}
            className="block h-7 w-auto dark:hidden"
          />
          <img
            src="/wordmark-dark.webp"
            alt="Diegesis"
            width={505}
            height={192}
            className="hidden h-7 w-auto dark:block"
          />
        </Link>
        <div className="flex items-center gap-1">
          {me.data?.role === 'admin' && (
            <Button asChild variant="ghost" size="sm">
              <Link to="/admin">관리자</Link>
            </Button>
          )}
          <SpotifyMenu />
          <LogoutButton />
          <ThemeToggle />
        </div>
      </div>
    </header>
  )
}
