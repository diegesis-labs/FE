# Phase 27: TDD 체제 도입

- 상태: 진행 중
- 선행 phase: 없음. `origin/main` `4168935`에서 시작한다
- 관련 이슈: [#62 TDD 체제 도입](https://github.com/diegesis-labs/FE/issues/62)
- 브랜치: `setup/62-tdd` (`main`의 `4168935`에서 만듦)
- 계획 커밋: (승인 후 이 문서만 커밋·푸시한 해시)
- 구현 커밋: `c3d2409` (`a8040af`~`c3d2409`). 작업 단계 6의 PR 확인은 남음
- 리뷰 문서: [27-tdd-review.md](../reviews/27-tdd-review.md) (리뷰 단계에서 작성)

## 목표

이 phase가 끝나면 FE에서도 동작을 바꾸는 코드를 **테스트 먼저** 쓴다. 테스트 러너(`pnpm test`)가 생기고, 로직 파일을 고치기 전에 실패하는 테스트를 `test(범위): RED — 설명` 커밋으로 남기며, 그 순서를 Claude Code 훅과 CI가 확인한다.

## 배경

- FE에는 제품 코드의 테스트가 하나도 없다. `pnpm test:scripts`는 작업 절차 검사와 훅의 테스트일 뿐이다. 동작이 맞는지는 lint·typecheck·build와 리뷰 때의 화면 확인에만 기대고 있다.
- BE는 처음부터 TDD로 간다: RED 커밋을 따로 남기고(BE `docs/DEVELOPMENT.md` 4.1절), 대응 테스트가 없는 로직 파일 쓰기를 훅이 막는다(BE `scripts/hooks/tdd-guard.sh`). RED 커밋이 테스트를 먼저 썼다는 유일한 증거라서 squash 머지도 쓰지 않는다. FE도 merge commit만 쓰므로 같은 방식을 그대로 받을 수 있다.
- [guardrails.md](../guardrails.md)의 원칙("같은 실수를 두 번 고치게 되면 lint·타입·테스트로 만들 수 있는지 먼저 본다")에서 테스트만 빠져 있다. 리더의 쪽 나누기·위치 계산처럼 화면으로만 확인하던 로직은 phase 13·14·26에서 여러 번 다시 고쳤다.
- Confluence 최신 회의록을 읽었다 (2026-12-03). 전체 회의 12-01과 개발팀 회의 12-03에 테스트·작업 절차에 관한 결정은 없다. 다만 12-03 개발팀 회의가 리더 동작을 바꾸기로 했다: 너비에 따른 1쪽·2쪽 자동 전환을 없애고 "페이지 뷰" 버튼으로만 바꾼다, 버튼을 누르거나 글자 크기 변경을 확정하면 다음 쪽 기준으로 `POST /api/books/{book_id}/position`을 다시 보낸다, 음악은 쪽이 처음 열린 때의 것을 유지한다. 이 작업은 `pages/book-reader`의 `lib`·`model`(쪽 나누기, 위치 계산)을 크게 고치므로, **그 phase보다 먼저** 이 phase를 끝내서 리더 변경을 테스트 먼저 하도록 한다.

## 범위

### 하는 것

1. **테스트 러너**: Vitest와 Testing Library를 넣고 `pnpm test`(한 번 실행), `pnpm test:watch`를 만든다. CI `check` job에 `pnpm test` 단계를 더한다 (같은 job이라 ruleset은 그대로).
2. **TDD 규칙**: CLAUDE.md "작업 순서 2. 구현"을 "실패하는 테스트 → RED 커밋 → 구현 → 커밋"으로 바꾸고, 커밋 종류에 `test`를 더한다.
3. **Claude Code 훅 (TDD 가드)**: `guard.mjs edit`에서, TDD 대상 파일(아래 정의)을 쓰려는데 옆에 대응 테스트 파일이 없으면 막는다.
4. **CI 작업 절차 검사**: `scripts/check-process.mjs`에 검사 7(RED가 구현보다 먼저)과 검사 8(RED 커밋의 테스트가 그 시점에 실제로 실패)을 더한다.
5. **씨앗 테스트**: 다음 리더 phase가 고칠 `pages/book-reader/lib`의 순수 함수와 `shared`의 순수 함수 몇 개에 지금 동작을 고정하는 테스트를 쓴다. 러너·설정이 실제로 도는지 확인하는 몫도 한다.
6. **양식과 문서**: phase 양식에 "테스트 계획" 절, 리뷰 양식에 TDD 확인 항목을 더하고, guardrails.md, architecture.md 6장, fe-system-design.md의 CI 그림, README를 고친다.

### 하지 않는 것

- **기존 코드 전체에 테스트를 소급해 붙이는 것.** 씨앗 테스트 몇 개만 쓴다. 테스트가 없는 기존 파일은 다음에 고칠 때 가드가 테스트를 먼저 쓰게 하므로, 고치는 곳부터 차례로 덮인다 (BE와 같은 방식).
- **UI 컴포넌트(`.tsx`)에 TDD를 강제하는 것.** 이번에는 `.ts` 로직 파일만 대상이다. 컴포넌트 테스트는 쓸 수 있게 환경만 만들고 강제하지 않는다 ("열린 질문 1").
- E2E·화면 검증(Playwright, axe), 시각 회귀. 별도 phase.
- 커버리지 수치 기준. 숫자를 채우려는 테스트가 생기기 쉬워서 두지 않는다.
- 리더 동작 변경 (12-03 회의 결정). 다음 phase.
- ruleset 변경. 새 job 없이 `check`에 단계를 더한다.

## 설계

### FSD 배치와 파일

제품 코드 슬라이스는 만들지 않는다. 테스트 파일은 **대상 파일 바로 옆**에 둔다 (`paginate.ts` ↔ `paginate.test.ts`). 슬라이스 안이므로 상대 경로로 import 하고, FSD import 규칙(steiger)이 테스트 파일에도 그대로 걸린다.

| 파일                                                                                         | 바꿀 것                                                                |
| -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `package.json`                                                                               | devDependencies(아래 "새 의존성"), `test`·`test:watch` 스크립트        |
| `vitest.config.ts`                                                                           | 새 파일. `vite.config.ts`를 합쳐 `@/` 별칭을 그대로 쓰고, 환경은 jsdom |
| `vitest.setup.ts`                                                                            | 새 파일. jest-dom 매처, 테스트마다 DOM 정리                            |
| `tsconfig.node.json`                                                                         | 위 두 설정 파일을 타입 검사에 넣는다                                   |
| `.github/workflows/ci.yml`                                                                   | `pnpm test` 단계, 검사 8을 위한 의존성 준비                            |
| `src/pages/book-reader/lib/*.test.ts` 등                                                     | 씨앗 테스트 (아래 "씨앗 테스트")                                       |
| `.claude/hooks/guard.mjs`                                                                    | `edit`에 TDD 가드                                                      |
| `.claude/settings.json`                                                                      | `Edit(./.claude/**)`를 사용자 확인에 더한다 (가드를 고칠 때)           |
| `scripts/check-process.mjs`                                                                  | 커밋 종류 `test`, 검사 7·8                                             |
| `scripts/check-process.test.mjs`, `claude-guard.test.mjs`                                    | 새 판정의 통과·실패 사례                                               |
| `CLAUDE.md`                                                                                  | 작업 순서 2, 명령, PR 전 명령, 커밋 종류, TDD 대상과 예외              |
| `docs/phases/_template.md`, `docs/reviews/_template.md`                                      | "테스트 계획" 절, TDD 확인 항목                                        |
| `docs/guardrails.md`, `docs/architecture.md`, `docs/design/fe-system-design.md`, `README.md` | 새 규칙의 강제 수단, CI 단계, 명령                                     |

### TDD 대상

`src/` 아래 `.ts` 파일 중 아래 예외를 뺀 것. 대응 테스트는 같은 폴더의 `<이름>.test.ts` 또는 `<이름>.*.test.ts`(테스트를 나눌 때)다. 다른 폴더의 같은 이름 테스트는 세지 않는다.

| 예외                               | 이유                                                            |
| ---------------------------------- | --------------------------------------------------------------- |
| `index.ts`                         | 슬라이스의 public API. 다시 내보내기만 한다                     |
| `types.ts`, `*-types.ts`, `*.d.ts` | 타입 선언. 판정 로직을 여기 쓰면 가드를 비켜 가므로 쓰지 않는다 |
| `*.test.ts`                        | 테스트 자신                                                     |
| `src/app/mocks/**`                 | 개발용 가짜 BE(MSW). 테스트 대역이지 제품 동작이 아니다         |
| `src/shared/config/**`             | 상수와 주소 목록                                                |
| `src/shared/lib/utils.ts`          | shadcn의 `cn` 하나 (클래스 합치기, 외부 라이브러리 그대로)      |

- 예외는 `guard.mjs`와 `check-process.mjs`가 **같은 목록 하나**를 읽는다 (한 곳에 두고 둘이 import). 예외를 더할 때는 줄마다 이유를 단다.
- `.tsx`는 대상이 아니다. 그래서 컴포넌트에 계산 로직이 커지면 `lib/`·`model/`의 `.ts`로 빼야 테스트를 쓸 수 있다. 이 phase에서는 그 방향을 CLAUDE.md "코드 규칙"에 한 줄로 적는다.

### TDD 순서 (CLAUDE.md "작업 순서 2. 구현"에 들어갈 내용)

1. phase 문서의 "테스트 계획"대로, 바꿀 동작을 확인하는 테스트를 먼저 쓴다.
2. `pnpm test`로 그 테스트가 **실패하는 것**을 본다. 실패 이유가 바라던 것인지(없는 함수, 틀린 값) 확인한다.
3. 테스트 파일만 `test(범위): RED — 설명`으로 커밋한다. 이 커밋을 RED 커밋이라고 부른다.
4. 구현해서 테스트를 통과시키고 `feat`·`fix`로 커밋한다.
5. 동작을 바꾸지 않는 정리는 테스트가 초록인 채로 `refactor`로 커밋한다 (RED 불필요).

지금 동작을 고정하기만 하는 테스트(씨앗 테스트처럼 이미 통과하는 테스트)는 `test(범위): 설명`으로, `RED —` 없이 커밋한다.

### Claude Code 훅: TDD 가드

| 시점         | 대상                                                                   | 판정        |
| ------------ | ---------------------------------------------------------------------- | ----------- |
| 파일 수정 전 | TDD 대상 파일인데 같은 폴더에 대응 테스트가 없음 (새 파일 만들기 포함) | 막음        |
| 파일 수정 전 | `.claude/**` (훅과 설정)                                               | 사용자 확인 |

- 막을 때의 메시지는 기대 위치(`<폴더>/<이름>.test.ts`)와 "테스트를 먼저 쓰세요. 이 파일이 TDD 대상이 아니라고 보면 가드를 고치지 말고 사용자에게 알리세요"를 담는다. BE에서 막힌 세션이 가드에 자기 예외를 더한 일이 있어서(BE tdd-guard 주석), 가드 파일 수정은 사용자 확인으로 묶는다.
- 훅은 테스트 파일이 **있는지**만 본다. 그 테스트가 이번 변경을 확인하는지는 CI 검사 7·8과 리뷰가 본다.
- 기존 phase 확인(승인된 phase 없음 → 사용자 확인)은 그대로 두고, TDD 가드를 그 뒤에 본다.

### CI 작업 절차 검사

| #   | 검사                | 통과 조건                                                                                                                                                                                                                                     |
| --- | ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | 커밋 메시지 (바꿈)  | 종류에 `test`를 더한다                                                                                                                                                                                                                        |
| 7   | RED가 구현보다 먼저 | PR의 `feat`·`fix` 커밋 중 TDD 대상 파일을 바꾼 것이 있으면, ① 그 첫 커밋보다 앞에 `test(…): RED — …` 커밋이 있고, ② RED 커밋은 테스트 파일(`*.test.ts`, `*.test.tsx`)만 바꾸며, ③ PR 끝 시점에 PR이 바꾼 TDD 대상 파일마다 대응 테스트가 있다 |
| 8   | RED가 실제로 실패   | RED 커밋마다 그 커밋을 꺼내 그 커밋이 바꾼 테스트 파일만 `vitest run`으로 돌려 **실패**하는지 본다. 통과하면 "RED 커밋인데 테스트가 통과합니다. 구현보다 먼저 쓴 테스트인지 확인하세요"로 실패                                                |

- 검사 7의 판정 단위는 PR이다. 커밋마다 파일을 짝지으면(BE 가드처럼) 한 기능이 여러 파일을 고칠 때 RED 커밋을 파일 수만큼 나눠야 해서 지나치다. 대신 ③으로 "고친 로직 파일에는 테스트가 있다"를 끝 시점에 본다.
- `- Phase: 없음 — 이유` 예외 PR과 Dependabot PR은 검사 7·8을 건너뛴다. 예외 PR은 동작이 바뀌지 않는 수정이라는 정의 때문이다.
- 검사 8은 `git worktree`로 RED 커밋을 따로 꺼내 돌린다 (작업 트리를 건드리지 않는다). 의존성은 PR 끝 시점의 `node_modules`를 그대로 쓴다. RED와 구현 사이에 의존성을 바꾸면 결과가 달라질 수 있다 ("위험 3").
- 로컬 `pnpm check:process`도 같은 검사를 한다. 검사 8이 느리면 `--skip-red-run`으로 끌 수 있게 하되 CI는 끄지 않는다.
- 셸 주입 방지는 Phase 05 그대로: `git`·`pnpm` 호출은 `execFileSync`에 인자 배열로, PR 정보는 이벤트 JSON 파일에서 읽는다.

### 씨앗 테스트

다음 리더 phase(12-03 결정)가 고칠 파일과, 여러 화면이 함께 쓰는 순수 함수부터 고른다. 지금 동작을 그대로 고정한다 (RED 아님).

| 파일                                            | 확인할 것 (예)                               |
| ----------------------------------------------- | -------------------------------------------- |
| `pages/book-reader/lib/paginate.ts`             | 문장이 쪽 높이를 넘으면 다음 쪽으로, 빈 챕터 |
| `pages/book-reader/lib/resolve-position.ts`     | 쪽 범위에서 보낼 문장 위치                   |
| `pages/book-reader/lib/resolve-chapter.ts`      | 챕터 경계에서 앞뒤 챕터 찾기                 |
| `pages/book-reader/lib/keyboard.ts`, `swipe.ts` | 키·끌기 거리에 따른 넘김 방향                |
| `shared/api/describe-error.ts`                  | 에러 코드별 문구 (401·403·네트워크)          |
| `shared/lib/format/format-date-time.ts`         | 시각 형식                                    |

각 파일의 실제 함수와 경계 사례는 구현 1단계에서 코드를 읽고 정한다. jsdom에서 재기 어려운 레이아웃(실제 글자 폭)에 기대는 함수는 입력으로 받는 크기 값을 넣어서 확인한다.

### 화면과 상태

화면 변경 없음.

### 새 의존성

모두 devDependencies. 설치 전에 이름(타이포스쿼팅), 관리 주체, 최근 배포일을 확인하고 `minimumReleaseAge`(3일)를 통과하는 버전을 쓴다. 확인 결과는 구현 1단계에서 이 표에 채운다.

| 패키지                        | 이유                                                | 관리 주체                      | 확인한 버전·배포일                                                |
| ----------------------------- | --------------------------------------------------- | ------------------------------ | ----------------------------------------------------------------- |
| `vitest`                      | Vite 설정(별칭, 플러그인)을 그대로 쓰는 테스트 러너 | vitest-dev (antfu, hiogawa 등) | 5.1.2 (2026-11-25). peer `vite ^8` 포함                           |
| `jsdom`                       | DOM이 필요한 훅·컴포넌트 테스트 환경                | jsdom (domenic 등)             | 31.0.1 (2026-11-13)                                               |
| `@testing-library/react`      | 훅(`renderHook`)과 컴포넌트 렌더                    | testing-library                | 16.3.3 (2026-08-27). peer React 19                                |
| `@testing-library/dom`        | 위의 peer 의존성                                    | testing-library                | 10.4.2 (2026-09-13)                                               |
| `@testing-library/user-event` | 키보드·포인터 입력 흉내 (리더 넘김)                 | testing-library                | 14.6.13 (2026-11-18). 최신 14.6.14는 12-02 배포라 3일 규칙으로 뺌 |
| `@testing-library/jest-dom`   | `toBeInTheDocument` 같은 DOM 매처                   | testing-library                | 8.0.0 (2026-11-19). peer `vitest >=5 <6`                          |

- MSW는 이미 있다 (`msw` 3.0.7). 테스트에서는 쓰지 않는다 ("열린 질문 4").
- 설치 뒤 `pnpm peers check`의 경고는 `steiger`가 쓰는 `tsconfck`의 TypeScript 5 요구 하나로, 이 phase 전부터 있던 것이다.
- Vitest 5.1.2가 Vite 8을 peer로 받는 것을 확인했다.

## 테스트 계획

이 phase는 `src/`의 동작을 바꾸지 않으므로 RED 커밋 대상이 없다. 대신 새 검사 코드(`check-process.mjs`, `guard.mjs`)는 같은 순서로 쓴다: 사례를 `scripts/*.test.mjs`에 먼저 쓰고 실패를 본 뒤 `test(scripts): RED — …`로 커밋하고 구현한다. (scripts는 TDD 대상 밖이지만, 이 phase가 만드는 규칙을 스스로 따른다.)

## 작업 단계

- [x] 1. 새 의존성을 확인하고(위 표 채우기) 설치한다. `vitest.config.ts`, `vitest.setup.ts`, `tsconfig.node.json`, `package.json` 스크립트를 만든다. 빈 테스트 하나로 `pnpm test`가 도는지, 테스트 파일이 `pnpm build` 결과에 들어가지 않는지, `pnpm lint`(ESLint·steiger)가 테스트 파일에서 무엇을 잡는지 본다.
- [x] 2. 씨앗 테스트를 쓴다 (`test(…)` 커밋, RED 아님).
- [x] 3. TDD 대상 판정(예외 목록)을 `scripts/`의 한 모듈로 만든다. 사례 먼저(RED 커밋).
- [x] 4. `guard.mjs` TDD 가드와 `settings.json`의 `.claude/**` 확인. 사례 먼저(RED 커밋).
- [x] 5. `check-process.mjs`에 커밋 종류 `test`, 검사 7·8. 사례 먼저(RED 커밋).
- [ ] 6. (`ci.yml` 단계와 로컬 확인은 끝남, PR 확인 남음) `ci.yml`에 `pnpm test` 단계. 이 phase의 PR에서 CI가 도는지, 확인용 커밋으로 ① RED 없이 `feat`가 TDD 대상을 고치면 검사 7이, ② 통과하는 테스트를 `RED —`로 커밋하면 검사 8이 실패하는지 본다. 확인용 커밋은 사용자 승인 후 force push로 지운다 (Phase 05와 같은 절차).
- [x] 7. CLAUDE.md, phase·리뷰 양식, guardrails.md, architecture.md 6장, fe-system-design.md, README를 고친다.
- [x] 8. `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm test`, `pnpm test:scripts`, `pnpm check:process`를 통과시킨다.

## 완료 기준

- [ ] `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm test`, `pnpm test:scripts`가 통과한다.
- [ ] `pnpm test`가 씨앗 테스트를 실행하고, CI `check`에서도 실행된다.
- [ ] 테스트 파일이 빌드 결과(`dist/`)에 들어가지 않는다.
- [ ] 테스트 파일에도 FSD 규칙(steiger)과 ESLint 가드레일이 걸린다 (일부러 어긴 테스트 파일로 확인 후 되돌림).
- [ ] Claude Code 훅: 대응 테스트가 없는 TDD 대상 파일 쓰기는 막히고, 테스트가 있거나 예외 목록에 있는 파일은 통과한다. `scripts/claude-guard.test.mjs`에 판정마다 사례가 있다.
- [ ] 검사 7·8마다 통과·실패 사례가 `scripts/check-process.test.mjs`에 있고 기대대로 나온다.
- [ ] 이 phase의 PR에서 확인용 커밋으로 검사 7과 검사 8이 각각 실패하고, 메시지가 무엇을 고칠지 알려준다 (확인 후 되돌림).
- [ ] 지난 PR 두 개(#57, #59)의 범위로 `check:process`를 돌리면 검사 7이 걸린다는 것을 기록한다. 이 phase 전 PR이라 소급하지 않는다 (Phase 05와 같음).
- [ ] guardrails.md에 "테스트 먼저" 규칙과 강제 수단(훅, 검사 7·8, 리뷰)이 실제와 맞게 적혀 있다.
- [ ] 새 의존성이 위 표에 적힌 것뿐이고, 표가 채워져 있다.

## 위험과 열린 질문

1. **TDD 대상에 `.tsx`를 넣을지** (결정: 이번엔 넣지 않음, 2026-12-03 사용자 결정). 컴포넌트까지 막으면 화면 수정(문구, 클래스) 하나에도 컴포넌트 테스트가 필요해져, 디자인 phase(20·21·26 같은)의 비용이 크게 늘어난다. 로직을 `.ts`로 빼는 규칙으로 시작하고, 컴포넌트에서 같은 버그가 되풀이되면 그때 넓힌다.
2. **가드 판정을 "막음"으로 할지 "사용자 확인"으로 할지** (결정: 막음, 2026-12-03 사용자 결정). phase 확인을 "사용자 확인"으로 둔 것은 예외(오타 등)를 훅이 판단할 수 없어서였다. TDD 가드는 예외 목록이 파일 단위로 분명하고, "사용자 확인"이면 습관적으로 승인하게 된다. 대상이 아니라고 보는 파일은 예외 목록에 이유와 함께 더한다.
3. **검사 8(RED 실측)을 이번에 넣을지** (결정: 넣음, 2026-12-03 사용자 결정). 검사 7만으로는 "통과하는 테스트에 RED라는 이름만 붙인 커밋"을 못 잡는다. 대신 CI 시간이 RED 커밋 수만큼 늘고, RED와 구현 사이에 의존성·설정을 바꾸면 RED 시점에 엉뚱한 이유로 실패할 수 있다(그래도 "실패"라 통과). 실패 이유가 맞는지는 리뷰가 본다.
4. **API 훅 테스트에서 MSW를 어떻게 쓸지** (결정: 쓰지 않음, 2026-12-03). 1단계에서 확인해 보니 테스트 파일에도 steiger가 그대로 걸려, `pages`의 테스트가 `@/app/mocks`를 import 하면 `fsd/forbidden-imports`·`fsd/no-public-api-sidestep`으로 실패한다. 가짜 BE 핸들러는 개발 화면용이라 상태(로그인, 적재한 책)를 `localStorage`에 두므로 테스트끼리 섞이기도 쉽다. 그래서 `api/` 파일의 테스트는 `vi.stubGlobal('fetch', …)`로 그 테스트가 필요한 응답만 만든다 (`vitest.config.ts`의 `unstubGlobals`가 테스트마다 되돌린다). 여러 테스트가 같은 응답을 되풀이하게 되면 그때 테스트용 응답 모음을 `shared`에 두는 phase를 연다.
5. **RED는 꾸밀 수 있다**: 아무 의미 없는 실패 테스트(`expect(1).toBe(2)`)도 검사 7·8을 통과한다. 리뷰 양식에 "RED 커밋의 테스트가 이번 변경의 완료 기준을 확인하는가"를 넣어 사람이 본다.
6. **테스트 파일과 Effect·타이머 금지 규칙**: 제품 레이어의 ESLint 규칙이 그 안의 테스트 파일에도 걸린다. 시간은 `vi.useFakeTimers()`로 다루면 규칙과 부딪히지 않을 것으로 본다. 부딪히면 테스트 파일만 규칙을 푸는 대신 계획 변경으로 이유를 남기고 정한다 (eslint 설정 변경은 사용자 확인).
7. **가드의 빈틈**: Claude에게만 걸린다(사람의 편집은 CI가 본다). 테스트 파일이 비어 있어도 "있음"으로 통과한다. 셸 명령(`cat > foo.ts`)으로 쓰면 Edit·Write 훅을 비켜 간다. 세션의 프로젝트 폴더가 FE 루트일 때만 걸린다 (Phase 05 위험 6과 같음).

8. **검사 7은 PR 단위라 앞선 아무 RED나 인정한다** (구현 때 확인). PR에 RED 커밋이 하나라도 앞에 있으면, 그 뒤의 다른 `feat`가 RED 없이 다른 대상 파일을 고쳐도 ①은 통과한다. ③(바꾼 대상 파일마다 테스트 있음)과 리뷰가 그 빈틈을 줄인다. 실제로 이 phase의 브랜치에서 RED 없는 `feat`를 넣어 보니, 앞선 scripts의 RED 때문에 ①이 통과했다 (범위를 그 커밋 하나로 좁히면 실패).
9. **검사 8은 설치된 `node_modules`를 임시 worktree에 이어 붙여 쓴다** (구현 때 겪음). worktree 안에서 pnpm이 실행 전 의존성 확인(`verifyDepsBeforeRun`)으로 다시 설치하면서, 이어 붙인 링크를 통해 원본 `node_modules`의 링크 41개(`prettier` 등)를 임시 경로로 바꿨고 worktree를 지우자 끊겼다. vitest는 node로 직접 실행하고, 자식 프로세스에 `pnpm_config_verify_deps_before_run=false`를 넣어 고쳤다. pnpm이 언제 다시 설치하는지는 그때그때 달라 통합 테스트만으로는 늘 잡히지 않아, 환경 값을 확인하는 테스트를 따로 두었다. pnpm 설정 이름이 바뀌면 다시 생길 수 있다.

## 변경 기록

- 2026-12-03: 작성
- 2026-12-03: 승인. 열린 질문 1~3은 추천대로 결정(`.tsx` 제외, 가드는 막음, 검사 8 포함). 질문 4는 1단계에서 정한다. 이슈 #62 생성, 브랜치 `setup/62-tdd`
- 2026-12-03: 계획 변경 - 의존성 확인 결과를 표에 채움(user-event는 3일 규칙으로 14.6.13). 열린 질문 4는 MSW를 테스트에 쓰지 않고 `fetch`를 바꿔 끼우기로 결정 (steiger가 테스트 파일의 `@/app/mocks` import를 막는 것을 확인)
- 2026-12-03: 구현 (작업 단계 6의 PR 확인 전). 계획과 다른 점: ① 훅은 TDD 가드(deny)를 phase 확인(ask)보다 **먼저** 본다. ask로 끝나면 승인 뒤 TDD 가드를 보지 않게 되기 때문이다. ② RED 커밋에 `scripts/*.test.mjs`도 들어갈 수 있게 했다 (이 phase가 scripts를 테스트 먼저 쓰므로). 검사 8은 그 테스트를 `node --test`로 돌린다. ③ 씨앗 테스트를 쓰다 기대값을 두 번 고쳤다: `pageForAnchor`는 앞 쪽에서 이어지는 문장이면 그 문장이 첫 문장인 쪽을 연다(코드 주석대로), `formatDateTime` 테스트는 실행 환경의 시간대에 기대지 않게 로컬 시각으로 만든다. ④ 검사 8 실행기가 원본 `node_modules`의 링크를 끊는 결함을 찾아 고쳤다 (위험 9, RED `02b5fd7`·`9a7f982`, 수정 `30fac51`). ⑤ 지난 PR #57(`2a85225` 등)과 #59(`9ab4dc7`)에 검사 7을 적용하면 RED 없음과 테스트 없는 대상 파일로 실패한다. 이 phase 전의 PR이라 소급하지 않는다. 위험 8·9를 더함
