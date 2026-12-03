import { useSyncExternalStore } from 'react'

const subscribe = (onChange: () => void) => {
  window.addEventListener('resize', onChange)
  return () => window.removeEventListener('resize', onChange)
}

const getSnapshot = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16

/**
 * 문서 루트 글자 크기(px). 브라우저 기본 글자 크기 설정을 따른다 (기본 16).
 * 설정을 바꾸면 이벤트가 따로 오지 않는다. rem으로 그린 요소의 크기가 바뀌어 다시 렌더될 때
 * `useSyncExternalStore`가 값을 다시 읽는다. 창 크기가 바뀔 때도 다시 읽는다.
 */
export function useRootFontSize() {
  return useSyncExternalStore(subscribe, getSnapshot, () => 16)
}
