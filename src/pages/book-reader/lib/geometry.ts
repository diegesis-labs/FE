/** 한 쪽 글줄의 최대 너비 (design-system 2.2 "긴 글은 최대 660px") */
export const MAX_PAGE_WIDTH = 660
/** 두 쪽 모드의 가운데 여백(제본선 자리) */
const SPREAD_GAP = 80
/** 리더 본문 줄 높이 배수 (`ChapterBody`의 `leading-[1.8]`). 쪽 높이를 줄 높이의 배수로 맞춰 쪽 아래에 반쯤 남는 공간을 줄인다 */
const LINE_HEIGHT_RATIO = 1.8
/** 쪽 아래에 비우는 음악 알약 자리: 알약 40px + 위아래 8px (Phase 39) */
export const DOCK_CLEARANCE = 56

export type PagesPerView = 1 | 2

export type PageGeometry = {
  /** 쪽 하나의 너비(px). 0이면 아직 무대 크기를 모름 */
  pageWidth: number
  pageHeight: number
  /** 단(쪽) 사이 간격. 두 쪽 모드에서는 가운데 여백 */
  gap: number
  /** 한 쪽에서 다음 쪽까지의 거리 = 쪽 너비 + 간격 */
  pageStride: number
  /** 한 화면에 보이는 쪽 수 (한 쪽 1, 두 쪽 2) */
  pagesPerView: PagesPerView
  /** 본문 글자 크기(px). 무대의 `--reader-font-size`가 된다 */
  fontSize: number
  /** 화면에 보이는 영역의 너비 */
  viewportWidth: number
  /** 쪽 위 여백 */
  padTop: number
  /** 쪽 아래 여백. 음악 알약이 본문을 가리지 않게 알약 자리 이상을 둔다 */
  padBottom: number
}

/**
 * 무대(상단·하단 막대 사이 영역) 크기, 한 화면의 쪽 수, 본문 글자 크기(px)로 쪽 크기를 정한다.
 * 쪽 수는 사용자가 고른 값이다. 화면 너비로 고르지 않는다 (Phase 30, 2026-12-03 회의 D1).
 */
export function pageGeometry(
  stageWidth: number,
  stageHeight: number,
  pagesPerView: PagesPerView,
  fontSize: number,
): PageGeometry {
  const spread = pagesPerView === 2
  const lineHeight = fontSize * LINE_HEIGHT_RATIO
  const desktop = stageWidth >= 768
  const padX = desktop ? 40 : 16
  const padY = desktop ? 40 : 24
  const gap = spread ? SPREAD_GAP : padX * 2
  const available = Math.max(0, stageWidth - padX * 2)
  const pageWidth = Math.floor(
    spread ? Math.min(MAX_PAGE_WIDTH, (available - gap) / 2) : Math.min(MAX_PAGE_WIDTH, available),
  )
  const padTop = padY
  const padBottom = Math.max(padY, DOCK_CLEARANCE)
  const rawHeight = Math.max(0, stageHeight - padTop - padBottom)
  const pageHeight = Math.floor(Math.floor(rawHeight / lineHeight) * lineHeight)

  return {
    pageWidth: Math.max(0, pageWidth),
    pageHeight,
    gap,
    pageStride: pageWidth + gap,
    pagesPerView,
    fontSize,
    viewportWidth: spread ? pageWidth * 2 + gap : pageWidth,
    padTop,
    padBottom,
  }
}

/** 본문 띠(CSS 다단)의 크기와 단 설정. 쪽 너비만큼씩 단이 오른쪽으로 이어진다 */
export function columnTrackStyle(geometry: PageGeometry) {
  return {
    width: geometry.pageWidth,
    height: geometry.pageHeight,
    columnWidth: geometry.pageWidth,
    columnGap: geometry.gap,
    columnFill: 'auto',
  } as const
}
