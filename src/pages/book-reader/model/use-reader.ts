import { useMutation, useQueries, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useSearchParams } from 'react-router'

import { type BookDetail, chapterQuery, lastPositionMutation } from '@/entities/book'
import {
  useElementSize,
  useFontsVersion,
  usePreloadGlyphs,
  useRootFontSize,
} from '@/shared/lib/dom'

import { pageGeometry } from '../lib/geometry'
import { nextViewRange, type PageLayout, pageForAnchor, visibleRange } from '../lib/paginate'
import { positionParams, resolvePosition } from '../lib/resolve-position'
import { canShowSpread } from '../lib/view-settings'
import { usePagination } from './use-pagination'
import { type SceneView, useSceneMusic } from './use-scene-music'
import { useViewSettings } from './use-view-settings'

/** 지금 챕터 앞뒤로 미리 받아 둘 챕터 수 (2026-11-24 FE·BE 회의 E4: 2챕터 정도 미리 받기) */
const PRELOAD_CHAPTERS = 2

export type Direction = 1 | -1

/**
 * 사용자가 넘긴 쪽. 같은 쪽 표·같은 기준 문장인 동안만 이 쪽 번호를 쓰고, 그 밖에는 기준 문장으로 쪽을 다시 찾는다.
 * 기준 문장(화면의 첫 문장)이 앞 쪽에서 이어지는 문장이면, 그 문장으로 찾은 쪽은 넘긴 쪽보다 한 쪽 앞이 되기 때문이다.
 * 쪽 표의 key에 챕터가 들어 있어서 다른 챕터의 값은 저절로 쓰이지 않는다.
 */
type TurnedPage = {
  layoutKey: string
  anchor: number
  page: number
}

/** 리더의 상태와 동작. 위치는 URL(`?chapter&s`)이 기준이다 */
export function useReader(book: BookDetail) {
  const [searchParams, setSearchParams] = useSearchParams()
  const viewSettings = useViewSettings()
  const fontsVersion = useFontsVersion()
  const stage = useElementSize<HTMLDivElement>()
  const rootFontSize = useRootFontSize()
  // 쪽 보기는 사용자가 고른 값을 따른다. 두 쪽을 담을 수 없는 무대에서만 한 쪽으로 그린다 (저장값은 그대로).
  const canSpread = canShowSpread(stage.width)
  const pagesPerView = viewSettings.settings.pagesPerView === 2 && canSpread ? 2 : 1
  // 본문 글자 크기 = 브라우저 기본 글자 크기 × 고른 단계. 브라우저 글자 크기 설정은 계속 따른다.
  const fontSize = rootFontSize * viewSettings.settings.fontScale
  const geometry = pageGeometry(stage.width, stage.height, pagesPerView, fontSize)

  const position = resolvePosition(book, searchParams)
  const chapter = useQuery({
    ...chapterQuery(book.id, book.version_no, position?.chapterNo ?? 0),
    enabled: position !== null,
  })
  const perView = geometry.pagesPerView
  const music = useSceneMusic(book.id, viewSettings.open)
  const { mutate: savePosition } = useMutation(lastPositionMutation(book.id))

  /** 쪽 표의 firstPage부터 한 화면과 그 다음 화면 (위치 알림에 쓴다, Phase 33) */
  const sceneView = (pageLayout: PageLayout, chapterNo: number, firstPage: number): SceneView => ({
    chapterNo,
    range: visibleRange(pageLayout, firstPage, perView),
    next: nextViewRange(pageLayout, firstPage, perView),
  })

  // 쪽 표를 새로 잰 순간: 기준 문장이 있는 화면을 음악에 알린다. 챕터가 바뀌었으면 도착이 된다.
  const { measureRef, layout } = usePagination(chapter.data, geometry, fontsVersion, (measured) => {
    if (!position) return
    const measuredPage = pageForAnchor(measured, position.anchor, position.atEnd)
    music.measured(
      sceneView(measured, position.chapterNo, Math.floor(measuredPage / perView) * perView),
    )
  })

  const index = book.chapters.findIndex((c) => c.chapter_no === position?.chapterNo)
  const prevChapter = index > 0 ? book.chapters[index - 1] : undefined
  const nextChapter = index >= 0 ? book.chapters[index + 1] : undefined

  // 앞뒤 챕터를 미리 받는다. 챕터 경계에서 넘기면 받아 둔 본문으로 바로 새 챕터를 그린다.
  const nearby =
    index >= 0
      ? book.chapters.filter((_, i) => i !== index && Math.abs(i - index) <= PRELOAD_CHAPTERS)
      : []
  const nearbyChapters = useQueries({
    queries: nearby.map((c) => chapterQuery(book.id, book.version_no, c.chapter_no)),
  })

  // 받아 둔 챕터(지금 + 앞뒤)에 나오는 글자의 글꼴 조각을 미리 받는다. 브라우저는 화면에 그리는 글자의
  // 조각만 받기 때문에, 미리 받지 않으면 처음 보는 쪽으로 넘길 때 다른 글꼴로 그려졌다가 바뀐다.
  const readable = [chapter.data, ...nearbyChapters.map((q) => q.data)].filter(
    (c) => c !== undefined,
  )
  usePreloadGlyphs(
    '--font-sans',
    readable.flatMap((c) => c.paragraphs.flatMap((p) => p.sentences.map((s) => s.text))).join(''),
  )
  usePreloadGlyphs('--font-display', readable.map((c) => c.title).join(''))

  const [turned, setTurned] = useState<TurnedPage | null>(null)

  let page = 0
  if (layout && position) {
    page =
      turned && turned.layoutKey === layout.key && turned.anchor === position.anchor
        ? turned.page
        : pageForAnchor(layout, position.anchor, position.atEnd)
  }
  const view = Math.floor(page / perView)
  const firstPage = view * perView
  const viewCount = layout ? Math.ceil(layout.pageCount / perView) : 0
  const range = layout ? visibleRange(layout, firstPage, perView) : null

  const canPrev = layout !== null && (view > 0 || prevChapter !== undefined)
  const canNext = layout !== null && (view < viewCount - 1 || nextChapter !== undefined)
  const atBookEnd = layout !== null && view === viewCount - 1 && nextChapter === undefined

  // 띠를 옮길 거리. 움직임 없이 바로 옮겨서 보이는 영역에는 글자만 바뀐 것으로 보인다 (Phase 29).
  const offset = view * perView * geometry.pageStride

  /** 한 화면(한 쪽 또는 두 쪽) 넘긴다. 챕터 끝이면 이웃 챕터로 바로 간다 */
  const turn = (dir: Direction) => {
    if (!layout || !position) return
    // Spotify 재생기는 사용자 조작 안에서 깨워야 뒤이은 재생이 막히지 않는다 (Phase 34 F).
    music.activate()

    const target = view + dir
    if (target >= 0 && target < viewCount) {
      const targetPage = target * perView
      const anchor = layout.ranges[targetPage]?.first ?? position.anchor
      setTurned({ layoutKey: layout.key, anchor, page: targetPage })
      setSearchParams(positionParams(position.chapterNo, anchor), { replace: true })
      savePosition({ chapter_no: position.chapterNo, first_sentence_idx: anchor })
      music.arrive(sceneView(layout, position.chapterNo, targetPage))
      return
    }

    const neighbor = dir > 0 ? nextChapter : prevChapter
    if (!neighbor) return
    // 이전 챕터로 갈 때는 마지막 문장을 기준으로 삼아 마지막 쪽이 보이게 한다.
    // 챕터를 넘는 것은 방문 기록에 쌓아서 뒤로 가기로 돌아갈 수 있게 한다.
    // 음악은 새 챕터의 쪽 표를 잰 순간 도착으로 알린다 (`usePagination`의 onMeasured).
    const anchor = dir > 0 ? neighbor.first_sentence_idx : neighbor.last_sentence_idx
    setSearchParams(positionParams(neighbor.chapter_no, anchor))
    savePosition({ chapter_no: neighbor.chapter_no, first_sentence_idx: anchor })
  }

  /** 목차에서 챕터로 바로 간다 (첫 쪽) */
  const goToChapter = (chapterNo: number) => {
    const meta = book.chapters.find((c) => c.chapter_no === chapterNo)
    if (!meta) return
    music.activate()
    setSearchParams(positionParams(chapterNo, meta.first_sentence_idx))
    savePosition({ chapter_no: chapterNo, first_sentence_idx: meta.first_sentence_idx })
    // 같은 챕터면 쪽 표를 다시 재지 않으므로 여기서 도착을 알린다. 다른 챕터면 쪽 표를 잰 순간 알린다.
    if (layout && position?.chapterNo === chapterNo) music.arrive(sceneView(layout, chapterNo, 0))
  }

  return {
    book,
    position,
    chapter,
    stageRef: stage.ref,
    geometry,
    fontsVersion,
    // 보기 설정 창이 닫히는 순간 음악이 다음 화면을 다시 미리 받는다 (Phase 33 A-4).
    viewSettings: {
      ...viewSettings,
      setOpen: (open: boolean) => {
        viewSettings.setOpen(open)
        if (!open) music.settingsClosed()
      },
    },
    music,
    canSpread,
    measureRef,
    layout,
    page: firstPage,
    view,
    viewCount,
    range,
    offset,
    canPrev,
    canNext,
    atBookEnd,
    turn,
    goToChapter,
  }
}

export type Reader = ReturnType<typeof useReader>
