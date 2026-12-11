import { useEffect, useRef } from 'react'

/**
 * 컴포넌트가 아직 붙어 있는지 묻는 함수를 돌려준다.
 * 비동기 응답이 떠난 화면의 상태를 바꾸거나 요청을 더 보내지 않도록, 응답 콜백에서 물을 때 쓴다.
 * - 처음 그린 뒤 Effect 전에 시작한 일도 붙어 있다고 본다 (쪽 표를 재는 ref 콜백이 Effect보다 먼저 돈다).
 * - StrictMode가 떼었다 다시 붙이면 다시 true다. 그래서 값을 붙잡지 말고 응답이 온 때에 부른다.
 * - 렌더 중에는 부르지 않는다.
 */
export function useIsMounted() {
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  return () => mountedRef.current
}
