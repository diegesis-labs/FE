// TDD 대상 판정. Claude Code 훅(.claude/hooks/guard.mjs)과 작업 절차 검사 7(scripts/check-process.mjs)이 같이 쓴다.
// 규칙과 이유: docs/phases/27-tdd.md "TDD 대상". 테스트: scripts/tdd-target.test.mjs
//
// 경로는 모두 레포 루트 기준 상대 경로(`src/...`)다.
// 이 파일은 Claude Code가 고치려 하면 사용자 확인을 받는다(.claude/settings.json). 막힌 세션이 예외를 스스로 넓히지 못하게.

/**
 * TDD 대상이 아닌 파일. 줄마다 이유를 단다. 예외를 더할 때는 사람이 정하고 phase 문서에 남긴다.
 * 정규식은 `src/`로 시작하는 상대 경로 전체에 맞춘다.
 */
export const TDD_EXCEPTIONS = [
  // 슬라이스의 public API. 다시 내보내기만 한다. 여기에 로직을 쓰면 가드를 비켜 가므로 쓰지 않는다.
  [/(^|\/)index\.ts$/, 'public API(index.ts)'],
  // 타입 선언. 판정 로직은 model/의 다른 파일에 둔다.
  [/(^|\/)(types|[\w-]+-types)\.ts$/, '타입 선언'],
  [/\.d\.ts$/, '타입 선언'],
  // 개발용 가짜 BE(MSW). 테스트 대역이지 제품 동작이 아니다.
  [/^src\/app\/mocks\//, '개발용 가짜 BE'],
  // 상수와 주소 목록.
  [/^src\/shared\/config\//, '상수'],
  // shadcn의 cn 하나 (클래스 합치기, 외부 라이브러리 그대로).
  [/^src\/shared\/lib\/utils\.ts$/, 'shadcn cn'],
]

const normalize = (path) => String(path).replaceAll('\\', '/')

/** 제품 코드 테스트 파일: `src/` 아래 `*.test.ts`, `*.test.tsx` */
export function isTestFile(path) {
  const rel = normalize(path)
  return rel.startsWith('src/') && /\.test\.tsx?$/.test(rel)
}

/** TDD 대상: `src/` 아래 `.ts` 중 테스트와 예외를 뺀 것. `.tsx`는 대상이 아니다 */
export function isTddTarget(path) {
  const rel = normalize(path)
  if (!rel.startsWith('src/') || !rel.endsWith('.ts')) return false
  if (isTestFile(rel)) return false
  return !TDD_EXCEPTIONS.some(([pattern]) => pattern.test(rel))
}

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * 대상 파일의 대응 테스트를 files(레포 루트 기준 경로 목록)에서 찾는다. 없으면 null.
 * 같은 폴더의 `<이름>.test.ts(x)` 또는 `<이름>.<무엇>.test.ts(x)`만 센다. 다른 폴더의 같은 이름은 세지 않는다.
 */
export function findTestFor(target, files) {
  const rel = normalize(target)
  const dir = rel.slice(0, rel.lastIndexOf('/') + 1)
  const name = rel.slice(dir.length).replace(/\.ts$/, '')
  const re = new RegExp(`^${escape(dir)}${escape(name)}(\\.[\\w-]+)?\\.test\\.tsx?$`)
  return files.map(normalize).find((f) => re.test(f)) ?? null
}

/** 대응 테스트를 둘 기본 위치 */
export const expectedTestPath = (target) => normalize(target).replace(/\.ts$/, '.test.ts')
