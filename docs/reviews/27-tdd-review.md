# Review 27: TDD 체제 도입

- 대상 phase: [27-tdd.md](../phases/27-tdd.md)
- 리뷰 대상: 브랜치 `setup/62-tdd`, 기준 커밋 `67f1645` (구현 `a8040af`~`c3d2409`와 구현 진행 기록)
- 리뷰 계획 커밋: (1절까지 쓰고 커밋·푸시한 해시)
- 작성일: 2026-12-03
- 결과: 진행 중

## 1. 리뷰 계획

### 1.1 변경 요약

`git diff 7018d60..67f1645` 기준 30개 파일 (phase 문서 제외 27개, `pnpm-lock.yaml` 제외).

- 테스트 환경: `package.json`(devDependencies 6개, `test`·`test:watch`), `pnpm-lock.yaml`, `vitest.config.ts`(vite 설정 합침, jsdom, `src/**/*.test.ts(x)`만), `vitest.setup.ts`(jest-dom, 정리), `tsconfig.app.json`(jest-dom 타입), `tsconfig.node.json`(설정 파일 두 개).
- 씨앗 테스트 8개 파일: 리더 `lib` 6개, `shared/api/describe-error`, `shared/lib/format/format-date-time`. 59개.
- `scripts/tdd-target.mjs`(TDD 대상·예외·대응 테스트 찾기)와 테스트.
- `.claude/hooks/guard.mjs`: `edit`에 TDD 가드(deny), phase 확인보다 먼저. `.claude/settings.json`: `Edit(./.claude/**)`, `Edit(./scripts/tdd-target.mjs)` ask.
- `scripts/check-process.mjs`: 커밋 종류 `test`, 검사 7(`checkRedBeforeImpl`), 검사 8(`checkRedFails`, 실행기 `runRedTests`: 임시 worktree + `node_modules` 링크, vitest는 node로 직접, `node --test`, `pnpm_config_verify_deps_before_run=false`), `--skip-red-run`.
- `.github/workflows/ci.yml`: `pnpm test` 단계, 검사 8 주석.
- 문서: CLAUDE.md, README, guardrails.md("테스트 먼저" 절), architecture.md 6장, fe-system-design.md CI 그림, phase·리뷰 양식.

계획과 다른 점 (phase 변경 기록에 있음): TDD 가드를 phase 확인보다 먼저 봄, RED 커밋에 `scripts/*.test.mjs` 허용, 검사 8 실행기의 `node_modules` 링크 결함 수정(위험 9), 열린 질문 4(MSW 대신 `fetch` 바꿔 끼우기).

### 1.2 완료 기준 확인 방법

| #   | 완료 기준                                                                                                     | 확인 방법                                                                                                                                  | 결과 |
| --- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ---- |
| 1   | `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm test`, `pnpm test:scripts`가 통과한다 | 기준 커밋에서 여섯 명령 종료 코드. PR CI `check`                                                                                           |      |
| 2   | `pnpm test`가 씨앗 테스트를 실행하고, CI `check`에서도 실행된다                                               | 로컬 결과의 파일·테스트 수. PR CI 로그의 `pnpm test` 단계                                                                                  |      |
| 3   | 테스트 파일이 빌드 결과(`dist/`)에 들어가지 않는다                                                            | `pnpm build` 뒤 `dist/`에서 테스트 이름(`describe(` 문자열, 테스트 제목)을 `grep`                                                          |      |
| 4   | 테스트 파일에도 FSD 규칙(steiger)과 ESLint 가드레일이 걸린다                                                  | 위층 import·슬라이스 내부 별칭 import·`setTimeout`·팔레트 클래스를 넣은 임시 테스트 파일로 `eslint`·`steiger` 실행 후 지움                 |      |
| 5   | 훅: 대응 테스트가 없는 TDD 대상 파일 쓰기는 막히고, 테스트가 있거나 예외인 파일은 통과한다. 판정마다 사례     | phase "Claude Code 훅: TDD 가드" 표와 `claude-guard.test.mjs` 대조. FE 폴더에서 연 새 Claude Code 세션에서 실제로 막히는지 (가능하면)      |      |
| 6   | 검사 7·8마다 통과·실패 사례가 `check-process.test.mjs`에 있고 기대대로 나온다                                 | 테스트 파일에서 검사별 통과·실패 사례를 센다. `pnpm test:scripts`                                                                          |      |
| 7   | 이 phase의 PR에서 확인용 커밋으로 검사 7과 검사 8이 각각 실패하고, 메시지가 무엇을 고칠지 알려준다            | 확인용 커밋 `09e3486`(통과하는 RED)·`f707293`(테스트 없는 로직 파일)을 올린 CI run 로그. 그 뒤 force push로 지웠는지                       |      |
| 8   | 지난 PR #57, #59 범위에서 검사 7이 걸린다는 기록                                                              | phase 변경 기록. 머지 커밋의 두 부모로 `--skip-red-run` 실행해 다시 확인                                                                   |      |
| 9   | guardrails.md에 "테스트 먼저" 규칙과 강제 수단이 실제와 맞게 적혀 있다                                        | 절의 줄마다 대응 코드(훅 판정, 검사 함수, CI 단계, settings 규칙)를 대조                                                                   |      |
| 10  | 새 의존성이 표에 적힌 것뿐이고, 표가 채워져 있다                                                              | `git diff 7018d60..67f1645 -- package.json`의 devDependencies와 phase 표 대조. 버전 배포일이 3일 규칙을 지키는지 `pnpm view <패키지> time` |      |

### 1.3 공통 확인 항목

| 영역   | 확인할 것                                                                  | 확인 방법                                                     | 결과 |
| ------ | -------------------------------------------------------------------------- | ------------------------------------------------------------- | ---- |
| FSD    | 아래 레이어가 위 레이어를 import 하지 않는다                               | 테스트 파일 import 검색, steiger 통과                         |      |
| FSD    | 같은 레이어 슬라이스끼리 import 하지 않는다                                | 위와 같음                                                     |      |
| FSD    | 슬라이스 밖에서는 `index.ts`로만 import 한다                               | 위와 같음 (`@/entities/book`만 씀)                            |      |
| 디자인 | 색은 의미 토큰만 쓴다                                                      | 해당 없음 (제품 코드·화면 변경 없음)                          |      |
| 디자인 | 라이트/다크 둘 다 깨지지 않는다                                            | 해당 없음                                                     |      |
| 접근성 | 글자 대비, 키보드, `aria-label`                                            | 해당 없음                                                     |      |
| 상태   | 로딩, 빈 상태, 에러 상태가 있다                                            | 해당 없음                                                     |      |
| 보안   | 새 의존성이 phase 문서에 적혀 있고 확인되었다                              | 1.2의 10                                                      |      |
| 보안   | 비밀값, 토큰이 코드나 커밋에 없다                                          | diff 검색. CI 권한이 `contents: read`뿐인지                   |      |
| TDD    | RED 커밋의 테스트가 phase의 테스트 계획과 이번 변경의 완료 기준을 확인한다 | RED 커밋 `b7a3e03`, `69c70bb`, `02b5fd7`, `9a7f982` diff 읽기 |      |
| TDD    | RED 커밋의 실패 이유가 바라던 것이다                                       | CI 검사 8 로그, 각 RED 커밋에서 테스트 실행 결과              |      |
| TDD    | 구현 뒤 테스트가 경계 사례도 다룬다                                        | 테스트 파일 읽기                                              |      |

### 1.4 이번 변경에서 특히 볼 것

- **RED 커밋의 실패 이유**: `b7a3e03`과 `02b5fd7`·`9a7f982`는 없는 export를 import 해서 파일 전체가 실패한다. 이런 실패도 검사 8은 "실패"로 본다. 각 RED 안의 개별 사례가 구현 뒤에 실제로 그 동작을 확인하는지(구현 전 실패가 import 오류뿐이어서 사례 하나하나가 확인되지 않았는지) 본다.
- **검사 8 실행기의 부작용**: 임시 worktree에 원본 `node_modules`를 이어 붙인다. 실행 뒤 `node_modules`의 링크가 그대로인지, 중간에 죽으면 worktree가 남는지(`git worktree list`), CI에서 같은 경로가 도는지.
- **검사 8의 시간**: RED 커밋 수만큼 vitest·`node --test`를 돈다. CI 로그의 "작업 절차 검사" 단계 시간.
- **셸 주입**: 새 `execFileSync` 호출이 인자 배열만 쓰는지. RED 커밋의 파일 이름(외부 입력)이 명령 인자로 들어가므로 `-`로 시작하는 파일 이름이 옵션으로 읽히지 않는지.
- **TDD 예외 정규식**: `types.ts`·`*-types.ts` 예외가 `prototypes.ts` 같은 이름을 빼지 않는지. `index.ts` 예외가 `reindex.ts`를 빼지 않는지.
- **훅 순서**: TDD 가드가 phase 확인보다 먼저라서, phase가 승인 전이어도 테스트 파일은 쓸 수 있고 대상 파일은 deny. 계획 변경 기록과 맞는지.
- **`vitest.config.ts`의 `restoreMocks`·`unstubGlobals`**: 앞으로 `fetch`를 바꿔 끼우는 테스트가 서로 섞이지 않는지.

## 2. 발견 사항

| #   | 심각도 | 위치 | 내용 | 조치 |
| --- | ------ | ---- | ---- | ---- |

## 3. 확인 못 한 것

-

## 4. 결론
