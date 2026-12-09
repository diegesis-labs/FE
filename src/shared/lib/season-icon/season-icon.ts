// 계절 탭 아이콘 (Phase 32). 홈 화면 아이콘(apple-touch-icon, manifest)은 설치할 때 한 번 받아 가므로 바꾸지 않는다.

const CHRISTMAS_FAVICON = '/favicon-christmas.ico'

/** 브라우저 시간으로 12월 1일 0시부터 12월 25일 끝까지면 `true` */
export function isChristmasSeason(date: Date): boolean {
  return date.getMonth() === 11 && date.getDate() <= 25
}

/**
 * 크리스마스 기간이면 탭 아이콘(`link[rel="icon"]`)을 크리스마스 버전으로 바꾼다.
 * 앱이 뜰 때 한 번 부른다. 탭을 열어 둔 채 기간이 끝나면 새로고침할 때까지 그대로 남는다.
 */
export function applySeasonalFavicon(doc: Document, now: Date): void {
  if (!isChristmasSeason(now)) return
  doc.querySelector<HTMLLinkElement>('link[rel="icon"]')?.setAttribute('href', CHRISTMAS_FAVICON)
}
