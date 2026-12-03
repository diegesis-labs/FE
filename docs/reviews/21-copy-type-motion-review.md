# Review 21: 화면 점검 MEDIUM 중 문구·타이포그래피·UI·모션 고치기

- 대상 phase: [21-copy-type-motion.md](../phases/21-copy-type-motion.md)
- 리뷰 대상: 브랜치 `design/47-copy-type-motion`, 기준 커밋 `29a0a11` (phase의 구현 커밋). 디자인 시스템 문서 `32d499f`, 구현 기록 `b7ed2b7`까지 본다
- 리뷰 계획 커밋: (이 절까지 쓰고 커밋한 뒤 적는다)
- 작성일: 2026-12-03
- 결과: 진행 중

## 1. 리뷰 계획

### 1.1 변경 요약

`git diff 117ad1e..32d499f` 기준 (계획 변경 커밋부터 디자인 시스템 문서 커밋까지). 26개 파일, +196 −52.

- `shared/api/describe-error.ts`: `ErrorTitles { notFound?, failed }`를 받는 `describeError(error, titles?)`. 404 설명 `주소가 바뀌었거나 없어졌을 수 있습니다.`, 그 밖 실패 `잠시 뒤 다시 시도해 주세요.`, 403 그 밖 코드 `권한이 있는 계정으로 로그인했는지 확인해 주세요.`로 고정. `error.message`를 더 쓰지 않는다. `notFound`가 없으면 404에도 `failed`를 쓴다.
- `shared/ui/error-state.tsx`: `titles`를 받아 넘긴다. 부르는 곳 8곳(`BookListPage`, `BookReaderPage`, `PageStage`, `AdminLayout`, `LoadedBookList`, `AdminBookPage`, `AdminBookVersionPage`, `AdminChapterPage`)에 제목.
- 문구: `ReaderBottomBar` `이전 쪽`·`다음 쪽`·`마지막 쪽입니다`, `ChapterToc` 목록 이름 `목차`, `RouteErrorPage` `페이지를 표시하지 못했습니다`, `NotFoundPage` `페이지를 찾을 수 없습니다`·`책 목록으로`, `BundleUploader` `이 페이지를 벗어나지 마세요`. `ThemeToggle`의 `aria-label`을 테마마다 완성된 문장으로 (`title`은 그대로).
- 줄바꿈: `index.css` `body`에 `wrap-break-word break-keep`. `ChapterBody`, `BookCard`의 `break-keep`을 지움.
- 아이콘 버튼: `button.tsx` `icon` 크기에 `[&_svg:not([class*='size-'])]:size-5`. `ChapterToc`·`ReaderBottomBar` 아이콘의 `size-5`를 지움. `ReaderTopBar` `책 목록` 링크와 `sheet.tsx` `닫기`를 `Button`(`ghost`, `icon`)으로.
- 본문 선택·끌기: `PageStage` `select-none` → `data-[dragging=true]:select-none`. `use-swipe.ts`가 끌기를 시작할 때 `takeOverSlide`(보이는 위치와 도착 위치의 차이)를 시작값으로 두고, 무대에 `data-dragging`을 붙이고 선택을 지운다. 끌지 않고 뗐을 때 누를 때나 뗄 때 선택이 있으면 탭으로 보지 않는다.
- 테마 전환: `ThemeProvider`가 `dark` 클래스를 바꾸기 전에 `transition: none !important` `<style>`을 넣고, 스타일을 한 번 계산하게 한 뒤 다음 프레임에 지운다. 클래스가 이미 맞으면(첫 화면) 아무것도 하지 않는다.
- 줄인 모션: `sheet.tsx` 내용에 `motion-reduce:data-[state=closed]:fade-out-0 motion-reduce:data-[state=open]:fade-in-0`.
- `docs/design-system.md`: 3.3 줄바꿈(새), 4.1 아이콘 버튼, 4.5 불러오기 실패, 4.7 문구(새, 용어 표), 5장 줄인 모션·테마 전환·끌기, 결정 기록.
- 계획과 다른 점: 끌기를 시작할 때 누르기 전 선택도 지움, 관리자 업로드 안내 용어, `책 목록` 버튼 글자색 (모두 계획 변경 `117ad1e`에 먼저 기록).

### 1.2 완료 기준 확인 방법

화면 확인은 목 개발 서버(`VITE_API_MOCK=true pnpm dev --port 5176`)를 리뷰 기준 커밋에서 띄우고 Chrome 확장(같은 출처 iframe, `PointerEvent` 디스패치, `getComputedStyle`)으로 한다. 구현 때 같은 작업 트리에서 잰 값이 있으면 다시 재서 비교한다.

| #   | 완료 기준                                                                                                       | 확인 방법                                                                                                                                                                 | 결과 |
| --- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| 1   | `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm test:scripts` 통과                      | 리뷰 기준 커밋에서 명령 실행. PR의 CI `check`                                                                                                                             |      |
| 2   | 목 시나리오 `error`·`chapter-error`와 책 목록 에러에서 제목이 표와 같고 설명에 `API 요청 실패`·상태 코드가 없다 | 책 목록(`error`), 리더 책(`error`, 없는 책 ID), 리더 장(`chapter-error`)의 `role="alert"` 글                                                                              |      |
| 3   | 관리자 책·버전·챕터 404 제목, 적재된 책 목록·관리자 관문 실패 제목이 표와 같다                                  | 없는 책·버전·챕터 주소, `chapter-error`(관리자 챕터), `error`(관문). 적재된 책 목록은 관리자로 연 뒤 시나리오를 `error`로 바꾸고 다시 불러오게 한다                       |      |
| 4   | 독자 화면에 `페이지`(쪽 뜻)·`챕터`·`홈으로`·해요체가 없고, 관리자 화면에 `장`(나눔 뜻)이 없다                   | `src`에서 주석을 뺀 문자열 grep (`페이지`, `챕터`, `홈으로`, `어요`·`세요` 끝맺음, 관리자 슬라이스의 `장`). 리더 화면의 `aria-label`·알림 문장                            |      |
| 5   | 테마 버튼 이름이 세 테마에서 표와 같다                                                                          | 테마 버튼을 세 번 누르며 `aria-label`                                                                                                                                     |      |
| 6   | 마우스 세로 끌기로 본문이 선택되고 그 뒤 탭해도 쪽이 넘어가지 않는다. 가로 끌기·탭은 쪽을 넘긴다                | 실제 마우스 끌기(`left_click_drag`)로 선택 → `getSelection()`·쪽 수, 탭 1번(선택 풀림, 쪽 그대로)·2번(넘어감), 가로 끌기(넘어감, 선택 없음, `data-dragging` 남지 않음)    |      |
| 7   | 320px에서 긴 영문 낱말이 넘치지 않는다. 리더 쪽 수가 바꾸기 전과 같다 (목 책, 5개 화면 크기)                    | 책 카드 제목·에러 설명에 긴 낱말을 넣고 가로 넘침. 쪽 수는 `main`(`1e2300a`)을 다른 포트로 띄워 같은 책·장·크기에서 비교                                                  |      |
| 8   | 아이콘만 있는 버튼(목차, 테마, 이전·다음 쪽, 책 목록(좁은 화면), 닫기)의 아이콘 20px, 버튼 40px                 | 각 버튼과 `svg`의 `getBoundingClientRect`. 책 목록은 좁은 화면(767px 이하)에서도                                                                                          |      |
| 9   | 테마 버튼을 누른 다음 프레임에 버튼·카드 바탕색이 이미 새 테마 값                                               | 누른 뒤 `requestAnimationFrame` 한 번에 잰 색과 600ms 뒤 색 비교 (세 테마). 비교용으로 `main`에서도 같은 측정을 해서 전에는 달랐는지 본다                                 |      |
| 10  | 미끄러지는 도중(100ms 뒤) 잡으면 잡은 직후 띠 위치가 잡기 직전과 2px 이내                                       | 다음 쪽 → 100ms 뒤 `pointerdown`, 직전 위치, 15px `pointermove` 직후 위치(손가락 이동을 뺀 차이). 장 경계를 넘는 미끄러짐에서도, 놓은 뒤 장이 바뀌는지                    |      |
| 11  | 움직임 줄이기 설정에서 시트가 `opacity`로 사라지고 `transform`은 바뀌지 않는다                                  | OS 설정을 바꿀 수 없으면 빌드 CSS의 `@media (prefers-reduced-motion:reduce)` 규칙과 `motion-safe` 미끄러짐 규칙이 함께 붙지 않는지 확인. 화면 확인을 못 하면 3절에 적는다 |      |
| 12  | 바뀐 화면(독자 화면과 관리자 화면 네 곳)에서 320px·1280px 가로 넘침이 없고, 다크 모드에서도 같다                | iframe 너비 320·1280에서 `scrollWidth - clientWidth` (라이트·다크). 리더·목차 시트·관리자 챕터 스크린샷                                                                   |      |

### 1.3 공통 확인 항목

| 영역   | 확인할 것                                                             | 확인 방법                                                                                   | 결과 |
| ------ | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ---- |
| FSD    | 아래 레이어가 위 레이어를 import 하지 않는다                          | `pnpm lint:fsd`(steiger), 바뀐 파일의 import                                                |      |
| FSD    | 같은 레이어 슬라이스끼리 import 하지 않는다                           | 같음                                                                                        |      |
| FSD    | 슬라이스 밖에서는 `index.ts`로만 import 한다                          | `ErrorTitles`가 `@/shared/api` 공개 API로 나가는지                                          |      |
| 디자인 | 색은 의미 토큰만 쓴다                                                 | diff에서 `#`, 팔레트 클래스 grep                                                            |      |
| 디자인 | 라이트/다크 둘 다 깨지지 않는다                                       | 1.2 #12 스크린샷                                                                            |      |
| 접근성 | 대비, 키보드, 아이콘 버튼 이름                                        | 닫기·책 목록 버튼의 글자 대비(라이트·다크), Tab으로 닿고 Enter로 동작, 포커스 링이 보이는지 |      |
| 상태   | 로딩, 빈 상태, 에러 상태                                              | 바꾼 것은 에러뿐. 로딩·빈 상태 문구가 그대로인지 diff                                       |      |
| 보안   | 새 의존성 없음                                                        | `package.json`, `pnpm-lock.yaml` diff                                                       |      |
| 보안   | 비밀값 없음, 넣는 `<style>`이 CSP(`style-src 'unsafe-inline'`)에 맞음 | diff 검색, `deploy/nginx/snippets/csp.conf`                                                 |      |

### 1.4 이번 변경에서 특히 볼 것

- **미끄러지는 도중 잡고 제자리에서 놓기**: `takeOverSlide`가 전환을 끄면 진행 중이던 미끄러짐의 `transitionend`가 오지 않는다. 놓을 때 `--drag-dx`가 0이 아니면 `settling`으로 다시 미끄러져 `transitionend` → `onSlideEnd`가 온다. 놓을 때 `--drag-dx`가 정확히 0이면 미끄러짐이 없어 `onSlideEnd`가 오지 않는다. 장 경계를 넘던 중이면 장이 바뀌지 않고 이웃 장 화면에 멈추는지 코드로 따라가 본다.
- **`pointercancel`로 끝난 끌기**: `data-dragging`과 인라인 `transition`이 남지 않는지.
- **터치 길게 누르기**: 브라우저가 선택을 시작하면 `pointercancel`이 오고 선택이 남는다. 그 뒤 탭이 쪽을 넘기지 않는지 (`hadSelection`). 실제 기기가 없으면 3절에 적는다.
- **선택 판단이 무대 밖 선택도 셈**: 계획의 위험 3. 상단 막대 제목 등을 선택한 채 무대를 탭하면 한 번은 넘어가지 않는다.
- **`describeError` 기본값**: `titles`가 없는 호출(`describeUploadFailure`의 401·403)에서 문구가 계획대로인지. 403 그 밖 코드의 설명이 바뀐 것이 업로드 실패 안내에도 나오는지.
- **`ThemeProvider` 효과**: React StrictMode에서 효과가 두 번 돌 때 `<style>`이 남지 않는지. 시스템 테마가 바뀔 때(`matchMedia` 변경)도 같은 길로 가는지.
- **`body`의 `wrap-break-word`**: `overflow-wrap: break-word`는 최소 내용 너비를 바꾸지 않아 표·flex 칸을 좁히지 않는다. 관리자 표의 ID 칸이 `wrap-anywhere`를 그대로 쓰는지.
- **시트 닫기 버튼 모양 변경**: 글자색 `muted-foreground` → `foreground`, hover 바탕 `accent`. 시트를 열 때 포커스가 가는 곳이 바뀌지 않았는지 (Radix가 첫 포커스 요소로 보냄).
- **문서 제목 변경**: `NotFoundPage`, `RouteErrorPage`의 `document.title`이 바뀜. 이 제목을 찾는 스크립트·테스트가 없는지.

## 2. 발견 사항

| #   | 심각도 | 위치 | 내용 | 조치 |
| --- | ------ | ---- | ---- | ---- |

## 3. 확인 못 한 것

## 4. 결론
