# Review 26: 화면 점검 LOW 정리

- 대상 phase: [26-low-polish.md](../phases/26-low-polish.md)
- 리뷰 대상: 브랜치 `design/47-low-polish`, 기준 커밋 `9ab4dc7` (phase의 구현 커밋). 디자인 시스템 문서 `3513e05`, 구현 기록 `480133e`까지 본다
- 리뷰 계획 커밋: `82fec20`
- 작성일: 2026-12-03
- 결과: 통과

## 1. 리뷰 계획

### 1.1 변경 요약

`git diff b689f2b..3513e05` 기준 (마지막 계획 변경부터 디자인 시스템 문서까지).

- 접근성: 로딩 문장 8곳 `role="status"`, 같은 요소·감싸는 요소의 `aria-busy` 지움(뼈대는 `aria-hidden`). 리더 `BookReaderPage`에 `<main>`(불러오는 중, 에러, 무대). 목차 버튼 `목차 열기`. `text-start`(`LoginPage`), `pe-14`(목차 머리), `file:me-3`(`BundleUploader`), 시트 닫기 `end-2`. 목차 목록 `overscroll-contain`.
- 타이포그래피: `NotFoundPage`·`RouteErrorPage` 제목 `text-3xl leading-tight md:text-4xl`. `html`에 `antialiased`. `shared/lib/dom/use-root-font-size.ts`(새, `useSyncExternalStore`로 루트 `font-size`, `resize` 구독). `pageGeometry`가 `rootFontSize`를 받아 줄 높이 = × 1.8.
- UI: `ReaderBottomBar` `min-h-14`. `ReaderTopBar`를 `grid-cols-[1fr_minmax(0,auto)_1fr]`로, 양쪽을 `div`로 감쌈. `App`에 `LucideProvider strokeWidth={1.5} nonScalingStroke`, 아이콘 6곳의 `strokeWidth` 지움.
- 모션: 시트 닫힘 `duration-200 ease-in`. `SETTLE_TRANSITION` `ease-out`. 목차 항목 `duration-150`.
- 색: `--skeleton`(라이트 `cream-100`, 다크 `pine-800`)과 뼈대 6곳 `bg-skeleton`. `accent-music` → `music`. `sidebar-*`, `chart-*`, `input` 지움.
- 문구: 빈 목록 두 곳.
- `docs/design-system.md`: 1.4, 1.5 표, 3.2, 4.6 아래 접근성 규칙, 5장 표, 6장 아이콘, 7장 토큰 확인, 결정 기록.
- 계획과 다른 점: 로딩 `aria-busy` 지움(`3e62d32`), 아이콘을 `absoluteStrokeWidth` 대신 `nonScalingStroke`(`b689f2b`). 둘 다 계획 변경을 먼저 커밋했다.

### 1.2 완료 기준 확인 방법

목 개발 서버(`VITE_API_MOCK=true pnpm dev --port 5176`)를 리뷰 기준 커밋에서 띄우고 Chrome 확장(같은 출처 iframe, `getComputedStyle`)으로 확인한다. 쪽 수 비교 기준은 phase 21 리뷰에서 `main`(`1e2300a`)으로 잰 값(이후 `d14316f`까지 리더 쪽 계산 변경 없음).

| #   | 완료 기준                                                                | 확인 방법                                                                                                    | 결과                                                                                                                                                                                                      |
| --- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | 다섯 명령 통과                                                           | 리뷰 기준 커밋에서 실행. PR의 CI `check`                                                                     | 통과. 리뷰 기준에서 다섯 명령 통과 (`test:scripts` 146개). CI `check`는 PR에서 확인                                                                                                                       |
| 2   | 로딩 문장 8곳에 `role="status"`                                          | grep. 목 지연(400ms) 동안 화면별 `[role=status]`와 `aria-busy` 조상 여부                                     | 통과. grep 8곳. 목 지연 중 책 목록·리더·관리자·관리자 책·버전·챕터 6곳에서 `[role=status]` 문장이 보였고 `aria-busy` 조상 없음. `AdminLayout`(라우터 로더가 먼저 받음)과 `ChapterBody` 뼈대는 코드로 확인 |
| 3   | 리더에 `<main>` 하나, 무대·로딩·에러가 안에                              | 리더 정상·로딩·에러(`error` 시나리오)에서 `main` 수와 위치                                                   | 통과. 정상·불러오는 중·에러 모두 `main` 1개. 무대(`[data-chapter]`)와 에러 상자(`role=alert`)가 `main` 안                                                                                                 |
| 4   | 목차 버튼 이름 `목차 열기`                                               | 접근 가능한 이름                                                                                             | 통과. `목차 열기`                                                                                                                                                                                         |
| 5   | `text-left`·`text-right`·`ml-`·`mr-`·`pl-`·`pr-` 없음 (시트 `side` 제외) | `src` grep                                                                                                   | 통과. `src`에 없음 (시트 `side` 분기만 남음)                                                                                                                                                              |
| 6   | 목차 목록 끝에서 더 굴려도 뒤 문서가 움직이지 않음                       | 계산된 `overscroll-behavior-y`. 목 책 목차는 짧아 스크롤이 안 생기면 3절에 적는다                            | 일부 확인. 목차 `nav`의 계산된 `overscroll-behavior-y: contain`. 목 책 목차(3~4장)는 짧아 스크롤이 생기지 않아 실제 굴림은 확인 못 함 (3절)                                                               |
| 7   | 오류 페이지 `h1` 크기 = 책 목록 `h1` (320, 1280)                         | 계산된 `font-size`. 라우트 에러는 띄우기 어려우면 클래스 비교                                                | 통과. 없는 페이지 `h1` 320px 30px·1280px 36px = 책 목록 `h1`. 라우트 에러는 띄우지 않고 클래스가 같음을 확인 (`text-3xl leading-tight md:text-4xl`)                                                       |
| 8   | `antialiased`                                                            | 계산된 `-webkit-font-smoothing`, 빌드 CSS의 `-moz-osx-font-smoothing`                                        | 통과. 계산된 `-webkit-font-smoothing: antialiased`, 빌드 CSS에 `-moz-osx-font-smoothing: grayscale` 1곳                                                                                                   |
| 9   | 루트 20px에서 쪽 높이가 36px 배수, 16px에서 쪽 수 같음                   | iframe 루트 `font-size`를 바꾸고(창 크기를 건드리지 않고) 쪽 높이·본문 줄 높이. 16px 쪽 수는 10개 장 × 5크기 | 통과. 루트 20px: 390px 쪽 높이 648 = 36 × 18, 1280px 576 = 36 × 16. 창 크기를 건드리지 않고 루트만 바꿔도 604 → 576으로 따라가고 되돌리면 604. 16px 쪽 수는 목 책 10개 장 × 5크기 모두 `main`과 같음      |
| 10  | 책 끝에서 글자 200%여도 하단 막대 글이 넘치지 않음                       | 320px, 루트 32px, 책 끝에서 막대와 글의 위치                                                                 | 통과 (예방). 320px·루트 32px·책 끝에서 막대 112px 안에 글(72px)이 들어감. 고치기 전 `h-14`도 rem이라 같이 커져서 넘치는 경우를 재현하지 못했다 (1.4)                                                      |
| 11  | 390·1280px에서 상단 제목 가운데가 화면 가운데와 1px 안                   | 제목 글자 범위의 가운데. 긴 제목일 때 넘침·말줄임                                                            | 통과. 390·1280px 모두 0.00px. 320px에 긴 제목을 넣으면 제목은 말줄임, 막대 넘침 0, 양쪽 버튼(40px, 40·40px) 그대로                                                                                        |
| 12  | 아이콘 `stroke-width` 1.5, 도형에 `vector-effect: non-scaling-stroke`    | 리더 아이콘 5개, 시트 닫기, 브레드크럼                                                                       | 통과. 리더 아이콘 5개, 브레드크럼 14px 화살표 모두 `stroke-width` 1.5, 도형에 `vector-effect: non-scaling-stroke`. 시트 닫기도 같은 `LucideProvider` 아래. 확대 수준별 화면은 3절                         |
| 13  | 시트 닫힘 200ms `ease-in`, 열림 300ms `ease-in-out`                      | 계산된 `animation-duration`·`animation-timing-function`                                                      | 통과. 열림 `0.3s cubic-bezier(0.4, 0, 0.2, 1)`, 닫힘 `0.2s cubic-bezier(0.4, 0, 1, 1)`(`ease-in`)                                                                                                         |
| 14  | 놓은 뒤 `ease-out`, 버튼 넘김 `ease-in-out`                              | 띠에 `data-settling`을 붙였을 때와 버튼을 누른 뒤의 `transition-timing-function`                             | 통과. `data-settling`이면 `ease-out`. 버튼 넘김은 `SLIDE_TRANSITION`(`ease-in-out`) 그대로이고 `data-settling`이 함께 붙으면 속성 선택자 쪽이 이겨 `ease-out`                                             |
| 15  | 목차 항목 150ms                                                          | 계산된 `transition-duration`                                                                                 | 통과. `0.15s`                                                                                                                                                                                             |
| 16  | 뼈대 `bg-skeleton`, 지운 토큰 없음                                       | grep (`src`의 뼈대, `index.css`)                                                                             | 통과. 뼈대 `bg-skeleton`(책 카드, 본문, 리더 첫 화면), `index.css`에 `accent-music`·`sidebar`·`chart-`·`--input` 없음                                                                                     |
| 17  | 빈 목록 문구                                                             | 목 `empty` 시나리오                                                                                          | 통과. `아직 읽을 수 있는 책이 없습니다. 책이 준비되면 여기에 보입니다.`, `아직 적재된 책이 없습니다. 위에서 묶음을 올리면 여기에 보입니다.`                                                               |
| 18  | 320·1280px 가로 넘침 없음, 다크도                                        | 책 목록, 리더, 관리자, 관리자 챕터, 없는 페이지, 로그인 × 라이트·다크                                        | 통과. 라이트·다크 × 6화면 × 320·1280px 모두 넘침 0, 다크 클래스 맞음                                                                                                                                      |

### 1.3 공통 확인 항목

| 영역   | 확인할 것                                 | 확인 방법                                                   | 결과                                                                                                          |
| ------ | ----------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| FSD    | 레이어 방향, 슬라이스 간 import, 공개 API | `pnpm lint:fsd`, `useRootFontSize`가 `@/shared/lib/dom`으로 | 통과. `pnpm lint:fsd` 문제 없음. `useRootFontSize`는 `@/shared/lib/dom` `index.ts`로                          |
| FSD    | 제품 레이어에서 효과·타이머를 쓰지 않음   | 새 훅은 `shared/lib`, `useSyncExternalStore`만              | 통과. 새 훅은 `shared/lib/dom`, `useSyncExternalStore`만. 제품 레이어에 효과·타이머 없음 (lint 가드레일 통과) |
| 디자인 | 의미 토큰만                               | diff 추가 줄 grep                                           | 통과. 추가 줄에 `#` 색·팔레트 클래스 없음                                                                     |
| 디자인 | 라이트/다크                               | 1.2 #18, 리더 스크린샷                                      | 통과. 1.2 #18                                                                                                 |
| 접근성 | 키보드, 이름, 대비                        | 상단 막대 Tab 순서(책 목록 → 목차 열기 → 테마)가 그대로인지 | 통과. 상단 막대 순서 `책 목록` → `목차 열기` → 테마 (grid로 감싸도 DOM 순서 같음). 아이콘 버튼 이름 그대로    |
| 상태   | 로딩·빈·에러                              | 1.2 #2, #3, #17                                             | 통과. 1.2 #2, #3, #17                                                                                         |
| 보안   | 새 의존성·비밀값 없음                     | `package.json` diff, diff 검색                              | 통과. `package.json`·`pnpm-lock.yaml` 변경 없음, 비밀값 없음                                                  |

### 1.4 이번 변경에서 특히 볼 것

- **루트 글자 크기 변경을 알아채는지**: 설정을 바꿔도 이벤트가 없다. 막대가 rem이라 무대 크기가 바뀌어 다시 렌더될 때 값을 다시 읽는다는 가정이 맞는지, 창 크기를 건드리지 않고 확인한다.
- **`getSnapshot`의 비용**: 렌더마다 `getComputedStyle`을 부른다. 끄는 동안은 리더가 다시 렌더하지 않으므로(띠의 CSS 변수만 바꿈) 쪽 넘김마다 한두 번이다.
- **`nonScalingStroke`**: 화면 배율(HiDPI, 확대)에서도 선이 CSS 1.5px인지. 확대하면 선도 같이 굵어지는지(브라우저 확대는 CSS px를 키우므로 같이 굵어져야 한다).
- **상단 막대 grid**: 키보드 순서, 시트 포털, 좁은 화면에서 양쪽 칸 최소 너비(버튼)가 지켜지는지.
- **`aria-busy`를 지운 것**: `AppLoading`(글 없는 첫 화면)은 그대로 둔다. 테스트나 스크립트가 `aria-busy`를 찾지 않는지.
- **지운 토큰**: `src`와 `scripts`에서 `bg-input`·`border-input`·`sidebar`·`chart`·`accent-music`을 쓰는 곳. `scripts/check-guardrails.mjs`의 사례 문자열에 `bg-accent-music`, `bg-chart-1`이 남는다 (이름 모양이 막히지 않는지 보는 사례라 동작에는 영향 없음).
- **하단 막대 `min-h-14`**: 고정 높이도 rem이라 글자를 키우면 같이 커진다. 고치기 전에도 넘쳤는지 확인해 예방인지 고침인지 적는다.

1.4 확인 결과:

- 루트 글자 크기 변경: 창 크기를 그대로 두고 루트만 20px로 바꿔도 쪽 높이가 576으로 바뀌었다. 막대(rem)가 커져 무대 크기가 바뀌고, 다시 렌더할 때 `useSyncExternalStore`가 값을 다시 읽는다.
- `getSnapshot` 비용: 리더가 다시 렌더할 때만 부른다. 끄는 동안은 CSS 변수만 바꿔 렌더가 없다. 문제 없음.
- `nonScalingStroke`: 선 굵기는 SVG 바깥 좌표계(CSS px) 기준이라 HiDPI에서도 1.5 CSS px, 브라우저 확대 때는 CSS px와 함께 커진다(사양). 확대 화면은 보지 않았다 (3절).
- 상단 막대 grid: Tab 순서 그대로, 목차 시트는 포털이라 영향 없음, 좁은 화면 긴 제목에서도 양쪽 버튼 크기 유지(1.2 #11).
- `aria-busy`: 남은 곳은 `AppLoading`(글 없음)과 로그아웃 버튼(요청 중 표시)뿐. 테스트·스크립트에서 찾는 곳 없음.
- 지운 토큰: `src`에서 쓰는 곳 없음. `scripts/check-guardrails.mjs` 사례 문자열에 `bg-accent-music`·`bg-chart-1`·`--sidebar-width`가 남는다. 의미 토큰 이름 모양이 막히지 않는지 보는 사례라 그대로 둔다 (가드레일 파일은 따로 바꾸지 않음).
- `min-h-14`: 고치기 전에도 넘치는 경우를 재현하지 못했다(1.2 #10). 예방으로 기록한다.

## 2. 발견 사항

발견 사항 없음.

## 3. 확인 못 한 것

- 목차 목록의 스크롤 번짐을 실제로 굴려 보기 (목 책 목차가 짧아 스크롤이 생기지 않음). 계산된 `overscroll-behavior`만 확인.
- 브라우저 확대·HiDPI에서 아이콘 선을 화면으로 보기 (사양과 속성만 확인).
- 실제 브라우저 글자 크기 설정 변경 (iframe 루트 `font-size`를 바꿔 같은 상황을 만들었다).
- 낭독기가 로딩 문장을 실제로 읽는지 (속성만 확인. 계획의 위험 2).
- CI `check` (PR에서 확인).

## 4. 결론

통과. 완료 기준 18개 중 17개 통과, 1개(#6 스크롤 번짐)는 계산된 스타일까지만 확인했다. 발견 사항은 없다. 계획 변경 두 건(`aria-busy` 지우기, `nonScalingStroke`)은 구현 전에 기록했다. 이 PR로 #47의 MEDIUM·LOW가 모두 끝난다.
