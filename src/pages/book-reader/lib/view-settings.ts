import { pageGeometry, type PagesPerView } from './geometry'

/** 글자 크기 단계 (브라우저 기본 글자 크기에 곱한다). 기본은 1 */
export const FONT_SCALES = [0.875, 1, 1.125, 1.25, 1.5] as const
export type FontScale = (typeof FONT_SCALES)[number]

export type ViewSettings = {
  pagesPerView: PagesPerView
  fontScale: FontScale
}

/** 이 기기에 보기 설정을 저장하는 `localStorage` 키 */
export const VIEW_SETTINGS_STORAGE_KEY = 'diegesis:reader-view'
/** 첫 방문 기본값을 두 쪽으로 할 데스크톱 크기 (Phase 07의 두 쪽 조건) */
export const DESKTOP_QUERY = '(min-width: 1024px) and (orientation: landscape)'
/** 두 쪽을 그릴 수 있는 쪽 하나의 최소 너비 */
export const MIN_SPREAD_PAGE_WIDTH = 320

/** 글자 크기를 한 단계 올리거나 내린다. 끝 단계에서는 그대로 */
export function stepFontScale(scale: FontScale, dir: 1 | -1): FontScale {
  const index = FONT_SCALES.indexOf(scale)
  const next = Math.min(FONT_SCALES.length - 1, Math.max(0, index + dir))
  return FONT_SCALES[next] ?? scale
}

const isFontScale = (value: unknown): value is FontScale =>
  FONT_SCALES.some((scale) => scale === value)

/** 저장한 문자열을 읽는다. 없거나 망가졌거나 범위 밖이면 null (첫 방문처럼 본다) */
export function parseViewSettings(raw: string | null): ViewSettings | null {
  if (raw === null) return null
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    return null
  }
  if (typeof value !== 'object' || value === null) return null
  const { pagesPerView, fontScale } = value as Record<string, unknown>
  if ((pagesPerView !== 1 && pagesPerView !== 2) || !isFontScale(fontScale)) return null
  return { pagesPerView, fontScale }
}

/** 첫 방문 기본값: 데스크톱 크기면 두 쪽, 아니면 한 쪽. 글자 크기는 100% */
export function defaultViewSettings(desktop: boolean): ViewSettings {
  return { pagesPerView: desktop ? 2 : 1, fontScale: 1 }
}

/** 이 무대 폭에서 두 쪽을 그릴 수 있는지. 쪽 하나가 최소 너비보다 좁아지면 한 쪽으로 그린다 */
export function canShowSpread(stageWidth: number): boolean {
  return pageGeometry(stageWidth, 0, 2, 16).pageWidth >= MIN_SPREAD_PAGE_WIDTH
}
