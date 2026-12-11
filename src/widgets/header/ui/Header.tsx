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
        {/* 로고가 없으므로 서비스명을 제목 서체로 쓴 워드마크를 쓴다. */}
        <Link to="/" className="font-display text-xl no-underline">
          Diegesis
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
