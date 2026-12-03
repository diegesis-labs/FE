# Review 26: 화면 점검 LOW 정리

- 대상 phase: [26-low-polish.md](../phases/26-low-polish.md)
- 리뷰 대상: 브랜치 `design/47-low-polish`, 기준 커밋 `9ab4dc7` (phase의 구현 커밋). 디자인 시스템 문서 `3513e05`, 구현 기록 `480133e`까지 본다
- 리뷰 계획 커밋: (이 절까지 쓰고 커밋한 뒤 적는다)
- 작성일: 2026-12-03
- 결과: 진행 중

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

| #   | 완료 기준                                                                | 확인 방법                                                                                                    | 결과 |
| --- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ | ---- |
| 1   | 다섯 명령 통과                                                           | 리뷰 기준 커밋에서 실행. PR의 CI `check`                                                                     |      |
| 2   | 로딩 문장 8곳에 `role="status"`                                          | grep. 목 지연(400ms) 동안 화면별 `[role=status]`와 `aria-busy` 조상 여부                                     |      |
| 3   | 리더에 `<main>` 하나, 무대·로딩·에러가 안에                              | 리더 정상·로딩·에러(`error` 시나리오)에서 `main` 수와 위치                                                   |      |
| 4   | 목차 버튼 이름 `목차 열기`                                               | 접근 가능한 이름                                                                                             |      |
| 5   | `text-left`·`text-right`·`ml-`·`mr-`·`pl-`·`pr-` 없음 (시트 `side` 제외) | `src` grep                                                                                                   |      |
| 6   | 목차 목록 끝에서 더 굴려도 뒤 문서가 움직이지 않음                       | 계산된 `overscroll-behavior-y`. 목 책 목차는 짧아 스크롤이 안 생기면 3절에 적는다                            |      |
| 7   | 오류 페이지 `h1` 크기 = 책 목록 `h1` (320, 1280)                         | 계산된 `font-size`. 라우트 에러는 띄우기 어려우면 클래스 비교                                                |      |
| 8   | `antialiased`                                                            | 계산된 `-webkit-font-smoothing`, 빌드 CSS의 `-moz-osx-font-smoothing`                                        |      |
| 9   | 루트 20px에서 쪽 높이가 36px 배수, 16px에서 쪽 수 같음                   | iframe 루트 `font-size`를 바꾸고(창 크기를 건드리지 않고) 쪽 높이·본문 줄 높이. 16px 쪽 수는 10개 장 × 5크기 |      |
| 10  | 책 끝에서 글자 200%여도 하단 막대 글이 넘치지 않음                       | 320px, 루트 32px, 책 끝에서 막대와 글의 위치                                                                 |      |
| 11  | 390·1280px에서 상단 제목 가운데가 화면 가운데와 1px 안                   | 제목 글자 범위의 가운데. 긴 제목일 때 넘침·말줄임                                                            |      |
| 12  | 아이콘 `stroke-width` 1.5, 도형에 `vector-effect: non-scaling-stroke`    | 리더 아이콘 5개, 시트 닫기, 브레드크럼                                                                       |      |
| 13  | 시트 닫힘 200ms `ease-in`, 열림 300ms `ease-in-out`                      | 계산된 `animation-duration`·`animation-timing-function`                                                      |      |
| 14  | 놓은 뒤 `ease-out`, 버튼 넘김 `ease-in-out`                              | 띠에 `data-settling`을 붙였을 때와 버튼을 누른 뒤의 `transition-timing-function`                             |      |
| 15  | 목차 항목 150ms                                                          | 계산된 `transition-duration`                                                                                 |      |
| 16  | 뼈대 `bg-skeleton`, 지운 토큰 없음                                       | grep (`src`의 뼈대, `index.css`)                                                                             |      |
| 17  | 빈 목록 문구                                                             | 목 `empty` 시나리오                                                                                          |      |
| 18  | 320·1280px 가로 넘침 없음, 다크도                                        | 책 목록, 리더, 관리자, 관리자 챕터, 없는 페이지, 로그인 × 라이트·다크                                        |      |

### 1.3 공통 확인 항목

| 영역   | 확인할 것                                 | 확인 방법                                                   | 결과 |
| ------ | ----------------------------------------- | ----------------------------------------------------------- | ---- |
| FSD    | 레이어 방향, 슬라이스 간 import, 공개 API | `pnpm lint:fsd`, `useRootFontSize`가 `@/shared/lib/dom`으로 |      |
| FSD    | 제품 레이어에서 효과·타이머를 쓰지 않음   | 새 훅은 `shared/lib`, `useSyncExternalStore`만              |      |
| 디자인 | 의미 토큰만                               | diff 추가 줄 grep                                           |      |
| 디자인 | 라이트/다크                               | 1.2 #18, 리더 스크린샷                                      |      |
| 접근성 | 키보드, 이름, 대비                        | 상단 막대 Tab 순서(책 목록 → 목차 열기 → 테마)가 그대로인지 |      |
| 상태   | 로딩·빈·에러                              | 1.2 #2, #3, #17                                             |      |
| 보안   | 새 의존성·비밀값 없음                     | `package.json` diff, diff 검색                              |      |

### 1.4 이번 변경에서 특히 볼 것

- **루트 글자 크기 변경을 알아채는지**: 설정을 바꿔도 이벤트가 없다. 막대가 rem이라 무대 크기가 바뀌어 다시 렌더될 때 값을 다시 읽는다는 가정이 맞는지, 창 크기를 건드리지 않고 확인한다.
- **`getSnapshot`의 비용**: 렌더마다 `getComputedStyle`을 부른다. 끄는 동안은 리더가 다시 렌더하지 않으므로(띠의 CSS 변수만 바꿈) 쪽 넘김마다 한두 번이다.
- **`nonScalingStroke`**: 화면 배율(HiDPI, 확대)에서도 선이 CSS 1.5px인지. 확대하면 선도 같이 굵어지는지(브라우저 확대는 CSS px를 키우므로 같이 굵어져야 한다).
- **상단 막대 grid**: 키보드 순서, 시트 포털, 좁은 화면에서 양쪽 칸 최소 너비(버튼)가 지켜지는지.
- **`aria-busy`를 지운 것**: `AppLoading`(글 없는 첫 화면)은 그대로 둔다. 테스트나 스크립트가 `aria-busy`를 찾지 않는지.
- **지운 토큰**: `src`와 `scripts`에서 `bg-input`·`border-input`·`sidebar`·`chart`·`accent-music`을 쓰는 곳. `scripts/check-guardrails.mjs`의 사례 문자열에 `bg-accent-music`, `bg-chart-1`이 남는다 (이름 모양이 막히지 않는지 보는 사례라 동작에는 영향 없음).
- **하단 막대 `min-h-14`**: 고정 높이도 rem이라 글자를 키우면 같이 커진다. 고치기 전에도 넘쳤는지 확인해 예방인지 고침인지 적는다.

## 2. 발견 사항

| #   | 심각도 | 위치 | 내용 | 조치 |
| --- | ------ | ---- | ---- | ---- |

## 3. 확인 못 한 것

## 4. 결론
