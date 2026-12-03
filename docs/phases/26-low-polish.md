# Phase 26: 화면 점검 LOW 정리

- 상태: 완료
- 선행 phase: [21 화면 점검 MEDIUM 중 문구·타이포그래피·UI·모션](21-copy-type-motion.md) (완료, PR #58 머지됨). `origin/main` `d14316f`에서 시작한다
- 관련 이슈: [#47](https://github.com/diegesis-labs/FE/issues/47) (LOW 18건. 이 phase로 #47을 닫는다)
- 브랜치: `design/47-low-polish`
- 계획 커밋: `2174a7d` (계획 변경 `3e62d32`, `b689f2b`)
- 구현 커밋: `9ab4dc7` (디자인 시스템 문서 `3513e05`)
- 리뷰 문서: [26-low-polish-review.md](../reviews/26-low-polish-review.md) (통과)

## 목표

2026-11-28 화면 점검의 LOW를 모두 정리해 #47을 닫는다. 작은 어긋남(정렬, 크기, 시간, 이름)을 디자인 시스템 규칙으로 맞추고, 규칙이 없던 것은 규칙을 정한다.

## 배경

#47의 MEDIUM 13건은 phase 20·21에서 끝났다. LOW는 #47 본문에 한 줄씩만 있고 자세한 점검 기록은 남아 있지 않다. 2026-12-03 `main` `d14316f`에서 항목마다 지금 코드를 다시 보고 아래 "범위"에 위치와 고칠 내용을 적었다.

Confluence 최신 회의록을 읽었다 (2026-12-03). 전체 회의 12-01과 12-02 회의 세 건(팀장, 음악팀, 텍스트팀)에 FE 화면 규칙 변경은 없다. 그 뒤 새 회의록은 없다.

## 범위

### 하는 것

#47 LOW 18건. 점검 분류(접근성·타이포그래피·UI·모션·색·문구)대로 묶는다.

**접근성**

1. **로딩 상태 알림**: `불러오는 중입니다` 문장 8곳(`AdminLayout`, `AdminBookPage`, `AdminBookVersionPage`, `AdminChapterPage`, `LoadedBookList`, `BookListPage`, `BookReaderPage`, `ChapterBody`)에 `role="status"`. 지금은 `aria-busy`뿐이라 낭독기가 읽지 않을 수 있다. 이 자리표시들의 `aria-busy`는 지운다: `aria-busy="true"` 안이나 같은 요소의 알림은 바쁨이 끝날 때까지 읽지 않을 수 있다. 뼈대는 `aria-hidden`.
2. **리더 `<main>`**: 리더는 `RootLayout` 밖이라 `<main>` 랜드마크가 없다. `BookReaderPage`에서 상단·하단 막대 사이(무대, 불러오는 중, 에러)를 `<main>`으로 감싼다.
3. **목차 버튼 이름**: `목차` → `목차 열기`. 시트가 열리면 버튼은 덮개 뒤라 누를 수 없으므로 이름이 늘 맞다. 테마 버튼처럼 동작으로 시작한다(4.7).
4. **논리 속성**: `text-left` → `text-start`(`LoginPage`), `pr-14` → `pe-14`(`ChapterToc` 시트 머리), `file:mr-3` → `file:me-3`(`BundleUploader`), 시트 닫기 `right-2` → `end-2`. 시트의 `side` 값(`left`·`right`)은 shadcn API의 물리 방향이라 그대로 둔다.
5. **시트 안 스크롤 번짐**: 목차 목록(`overflow-y-auto`)에 `overscroll-contain`. 목록 끝에서 더 굴려도 뒤 리더가 움직이지 않는다.

**타이포그래피**

6. **404·라우트 에러 제목 크기**: `NotFoundPage` `text-2xl leading-snug`, `RouteErrorPage` `text-2xl md:text-3xl`가 서로 다르고, 다른 화면의 `h1`(`text-3xl leading-tight md:text-4xl`, 3.2 `h1`)과도 다르다. 둘 다 `h1` 크기로 맞춘다.
7. **글꼴 다듬기**: `html`에 `-webkit-font-smoothing`만 있다. Tailwind `antialiased`(`-webkit-`·`-moz-osx-` 둘 다)로 바꾼다.
8. **리더 줄 높이**: `geometry.ts`의 `LINE_HEIGHT = 28.8`(16px × 1.8) 고정. 브라우저 기본 글자 크기를 키우면 본문 줄 높이는 커지는데 쪽 높이는 28.8의 배수라 쪽 아래 여백이 커진다. 문서 루트 글자 크기 × 1.8로 계산한다 (`shared/lib/dom`에 `useRootFontSize`).

**UI**

9. **하단 막대 높이**: `ReaderBottomBar` `h-14` → `min-h-14`. 글자를 200%로 키우면 책 끝의 두 줄(`마지막 쪽입니다 · 책 목록으로`)이 막대 밖으로 넘친다. 무대 크기는 막대를 뺀 나머지로 재므로 쪽 계산은 따라간다.
10. **상단 막대 제목 가운데**: 제목은 왼쪽 `책 목록`과 오른쪽 버튼 둘(목차, 테마, 간격 포함 88px) 사이에 있어서 양쪽 너비가 다르면 화면 가운데에서 비켜 간다. 좁은 화면은 왼쪽 40px라 24px, 넓은 화면은 왼쪽 약 92px라 2px쯤 비켜 있다. `grid-cols-[1fr_minmax(0,auto)_1fr]`로 양쪽 칸을 같은 너비로 두고 제목을 가운데 칸에 둔다. 긴 제목은 지금처럼 말줄임.
11. **아이콘 선 굵기**: `strokeWidth={1.5}`는 24px 기준이라 20px 아이콘은 1.25px, 브레드크럼 14px 화살표(기본 2)는 1.17px로 그려진다. `App`에 `LucideProvider`(`strokeWidth={1.5}`, `nonScalingStroke`)를 두어 모든 아이콘을 1.5px 선으로 맞추고, 아이콘마다 준 `strokeWidth`는 지운다.

**모션**

12. **시트 닫힘 시간**: 열림·닫힘이 모두 300ms `ease-in-out`. 닫힘은 200ms `ease-in`으로 줄인다. 사라지는 것은 나타나는 것보다 짧게.
13. **끌기를 놓은 뒤 이징**: 놓은 뒤 미끄러짐(`SETTLE_TRANSITION`)이 `ease-in-out`이라 손을 뗀 순간 한 번 멈칫한다. 이미 움직이는 중이므로 `ease-out`으로. 버튼·탭으로 넘길 때(`SLIDE_TRANSITION`)는 `ease-in-out` 그대로.
14. **목차 hover 시간**: 목차 항목 hover 색 전환 250ms. 목록을 훑으면 지나간 항목들의 색이 늦게 따라온다. 목록 항목은 150ms.

**색**

15. **뼈대 색 토큰**: 불러오는 중 뼈대(`BookCardSkeleton`, `ChapterBodySkeleton`, 리더 첫 화면)가 안내 상자와 같은 `bg-muted`. `--skeleton` 토큰(처음 값은 `muted`와 같음)을 두고 뼈대는 `bg-skeleton`을 쓴다.
16. **`accent`와 `accent-music` 이름**: shadcn `accent`(hover 바탕)와 음악 포인트 `accent-music`(초록)이 이름만 비슷하고 쓰임이 다르다. `accent-music` → `music`. 아직 쓰는 곳은 없다.
17. **쓰지 않는 토큰**: `sidebar-*` 8개, `chart-1~5`, `input`을 지운다 (사이드바·차트 계획 없음, 입력창 테두리는 `control-border`, 4.2). `card`·`popover`는 shadcn 컴포넌트를 들일 때 바로 쓰므로 둔다.

**문구**

18. **빈 목록 문구**: 다음에 무엇이 일어나는지 말한다.
    - 책 목록: `아직 읽을 수 있는 책이 없습니다.` → `아직 읽을 수 있는 책이 없습니다. 책이 준비되면 여기에 보입니다.`
    - 관리자 적재된 책: `아직 적재된 책이 없습니다.` → `아직 적재된 책이 없습니다. 위에서 묶음을 올리면 여기에 보입니다.`

**문서**

19. design-system: 1.4·1.5(`music`, `skeleton`, 지운 토큰), 3.2(오류 페이지 제목도 `h1`), 4.6 근처 접근성(로딩 `role="status"`, 논리 속성), 5장(닫힘 200ms `ease-in`, 놓은 뒤 `ease-out`, 목록 hover 150ms), 6장(아이콘 1.5px 절대 굵기), 결정 기록.

### 하지 않는 것

- 세로 스크롤로 읽는 리더 모드 (phase 19에서 미룸, #47 밖).
- 시트의 `side` 이름을 논리 방향(`start`·`end`)으로 바꾸기. shadcn API를 바꾸게 된다.
- `card`·`popover` 토큰 지우기 (위 17).
- 리더 장 제목(`h2`)의 높이를 줄 높이 배수로 맞추기. 쪽 계산은 실제 그린 결과로 하므로 어긋나지 않는다.

## 설계

### FSD 배치

| 레이어   | 슬라이스                                                     | 세그먼트       | 만들거나 바꿀 것                                                                                                                         |
| -------- | ------------------------------------------------------------ | -------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| app      | (없음)                                                       | (루트)         | `App.tsx`에 `LucideProvider`                                                                                                             |
| app      | (없음)                                                       | styles         | `antialiased`, `--skeleton`, `--music`, 쓰지 않는 토큰 지우기                                                                            |
| app      | (없음)                                                       | layouts        | `AdminLayout` 로딩 `role="status"`                                                                                                       |
| shared   | (없음)                                                       | lib            | `dom/use-root-font-size.ts` (새)                                                                                                         |
| shared   | (없음)                                                       | ui             | `sheet`(닫힘 200ms `ease-in`, 닫기 `end-2`)                                                                                              |
| entities | `book`                                                       | ui             | `BookCardSkeleton` `bg-skeleton`                                                                                                         |
| features | `theme-toggle`                                               | ui             | `strokeWidth` 지우기                                                                                                                     |
| pages    | `book-reader`                                                | ui, lib, model | `<main>`, 막대(`min-h-14`, 제목 가운데), 목차(이름, `pe-14`, `overscroll-contain`, hover 150ms), 놓은 뒤 `ease-out`, 줄 높이, 뼈대, 로딩 |
| pages    | `book-list`, `not-found`, `route-error`, `login`             | ui             | 빈 목록 문구, 제목 크기, `text-start`, 로딩                                                                                              |
| pages    | `admin`, `admin-book`, `admin-book-version`, `admin-chapter` | ui             | 빈 목록 문구, `file:me-3`, 로딩                                                                                                          |

### 줄 높이

- `useRootFontSize()`: `getComputedStyle(document.documentElement).fontSize`를 읽는다. 브라우저 글자 크기 설정을 바꾸면 Chrome은 새로고침 없이 바로 바꾸므로, `resize`(설정이 바뀌면 무대도 다시 잰다)와 함께 `useSyncExternalStore`로 다시 읽는다.
- `pageGeometry(width, height, spread, lineHeight)`: `lineHeight = rootFontSize × 1.8`. 본문 `text-base leading-[1.8]`과 같은 식이다. 기본 16px이면 지금과 같다.

### 상단 막대

```
[책 목록      ][   봄·봄 · 2장   ][      목차 테마]
 1fr (왼쪽 맞춤)   minmax(0,auto)      1fr (오른쪽 맞춤)
```

### API

없음.

### 화면과 상태

- 로딩: 문장은 그대로, `role="status"`만 더한다.
- 빈 상태: 위 18의 문구.
- 에러: 바꾸지 않는다.

### 새 의존성

없음. `LucideProvider`는 이미 쓰는 `lucide-react` 1.73에 있다.

## 작업 단계

- [x] 1. 접근성: 로딩 `role="status"`, 리더 `<main>`, `목차 열기`, 논리 속성, `overscroll-contain`
- [x] 2. 타이포그래피: 오류 페이지 제목 크기, `antialiased`, 줄 높이(`useRootFontSize`)
- [x] 3. UI: 하단 막대 `min-h-14`, 상단 막대 제목 가운데, `LucideProvider`
- [x] 4. 모션: 시트 닫힘, 놓은 뒤 `ease-out`, 목차 hover 150ms
- [x] 5. 색: `skeleton`, `music`, 쓰지 않는 토큰 지우기
- [x] 6. 문구: 빈 목록
- [x] 7. design-system 문서
- [x] 8. 화면 확인 (아래 완료 기준), `pnpm format:check`·`lint`·`typecheck`·`build`·`test:scripts`

## 완료 기준

- [x] `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm test:scripts`가 통과한다.
- [x] 로딩 문장 8곳에 `role="status"`가 있다 (grep, 목 지연 중 화면).
- [x] 리더에 `<main>`이 하나 있고 무대·로딩·에러가 그 안에 있다.
- [x] 목차 버튼의 접근 가능한 이름이 `목차 열기`다.
- [x] `src`에 `text-left`·`text-right`·`ml-`·`mr-`·`pl-`·`pr-`가 없다 (시트 `side` 값 제외, grep).
- [ ] 목차 목록 끝에서 휠을 더 굴려도 뒤 문서의 스크롤 위치가 바뀌지 않는다. (계산된 `overscroll-behavior: contain`까지만 확인. 목 책 목차가 짧아 스크롤이 생기지 않음, 리뷰 문서 3절)
- [x] 없는 페이지·라우트 에러의 `h1` 글자 크기가 책 목록 `h1`과 같다 (320px, 1280px).
- [x] `html`의 계산된 `-webkit-font-smoothing`이 `antialiased`이고, CSS에 `-moz-osx-font-smoothing: grayscale`이 있다.
- [x] 루트 글자 크기 20px에서 리더 쪽 높이가 36px(20 × 1.8)의 배수이고, 16px에서는 쪽 수가 바꾸기 전과 같다 (목 책, 5개 화면 크기).
- [x] 책 끝에서 글자를 200%로 키워도 하단 막대 안의 글이 막대 밖으로 넘치지 않는다.
- [x] 390px·1280px에서 상단 막대 제목(짧은 제목)의 가운데가 화면 가운데와 1px 안이다.
- [x] 모든 lucide 아이콘이 `stroke-width` 1.5이고 도형에 `vector-effect: non-scaling-stroke`가 있다 (그린 크기와 상관없이 선 1.5px).
- [x] 시트 닫힘 애니메이션이 200ms `ease-in`, 열림은 300ms `ease-in-out`이다 (계산된 `animation-duration`·`animation-timing-function`).
- [x] 끌기를 놓은 뒤 띠의 `transition-timing-function`이 `ease-out`이고, 버튼으로 넘길 때는 `ease-in-out`이다.
- [x] 목차 항목의 `transition-duration`이 150ms다.
- [x] 뼈대 세 곳이 `bg-skeleton`이고, `index.css`에 `accent-music`·`sidebar`·`chart-`·`--input`이 없다.
- [x] 빈 목록 두 곳의 문구가 위 18과 같다 (목 시나리오 `empty`).
- [x] 바뀐 화면에서 320px·1280px 가로 넘침이 없고, 다크 모드에서도 같다.

## 위험과 열린 질문

1. **선을 1.5px로 고정하면 20px 아이콘이 조금 굵어진다** (1.25px → 1.5px). 디자인 시스템 6장 "선 두께 1.5로 얇게"를 실제 굵기로 읽은 것이다. 너무 굵어 보이면 1.25px로 정하고 계획을 고친다.
2. **`role="status"`를 새로 그리는 경우**: 알림 영역은 미리 있어야 확실히 읽힌다. 로딩 문장은 화면과 함께 새로 생기므로 낭독기에 따라 읽지 않을 수 있다. 이 phase에서는 `role`만 맞추고, 늘 두는 알림 영역은 만들지 않는다.
3. **토큰을 지운 뒤 shadcn 컴포넌트를 들이면** `bg-sidebar`·`border-input` 같은 클래스가 아무 색도 내지 않는다. 디자인 시스템 7장에 "들인 뒤 4장에 맞게 고칠 때 토큰도 확인" 한 줄을 더한다.
4. **줄 높이와 글꼴 조각 재측정**: 루트 글자 크기가 바뀌면 무대 크기와 줄 높이가 함께 바뀌어 쪽 표를 다시 잰다. 이미 화면 크기 변경 때 하는 일과 같다.

## 변경 기록

- 2026-12-03: 작성. #47 LOW 18건
- 2026-12-03: 승인. 아이콘은 1.5px 절대 굵기, `card`·`popover` 토큰은 남김, 로딩은 `role="status"`만
- 2026-12-03: 계획 변경 - 구현 전 확인. 로딩 문장에 `role="status"`를 주면서 같은 요소·감싸는 요소의 `aria-busy`는 지운다 (`aria-busy` 안의 알림은 늦게 읽히거나 읽히지 않음)
- 2026-12-03: 계획 변경 - 구현 중 확인. `absoluteStrokeWidth`는 아이콘의 `size` 값(기본 24)으로 계산해서 CSS로 크기를 주는 우리 아이콘에는 효과가 없다. 같은 결과를 내는 `nonScalingStroke`(`vector-effect: non-scaling-stroke`)로 바꾼다
- 2026-12-03: 리뷰 통과, 발견 사항 없음. 완료
