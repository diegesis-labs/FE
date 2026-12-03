// 시각은 브라우저의 시간대로, 24시간제로 보여 준다. 예: 2026. 12. 1. 14:12
const DATE_TIME = new Intl.DateTimeFormat('ko-KR', {
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

/** BE의 ISO 8601 시각(UTC)을 화면에 보여 줄 글로 바꾼다. 읽을 수 없는 값은 그대로 돌려준다 */
export function formatDateTime(iso: string): string {
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? iso : DATE_TIME.format(date)
}
