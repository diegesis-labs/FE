import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'

/**
 * 주소의 쿼리 값 하나를 처음 렌더에서 읽고, 렌더 뒤 주소에서 그 쿼리만 `replace`로 지운다.
 * 한 번 보여 줄 결과(예: `/?spotify=connected`)가 새로고침·뒤로 가기에 다시 뜨지 않게 한다.
 * 지운 뒤에도 읽은 값은 그대로 돌려준다. 다른 쿼리는 남긴다.
 */
export function useTakeSearchParam(name: string): string | null {
  const [params, setParams] = useSearchParams()
  const [value] = useState(() => params.get(name))
  const present = params.has(name)

  useEffect(() => {
    if (!present) return
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous)
        next.delete(name)
        return next
      },
      { replace: true },
    )
  }, [present, name, setParams])

  return value
}
