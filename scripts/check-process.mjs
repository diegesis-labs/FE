// 작업 절차 검사: CLAUDE.md "작업 순서"와 "Git" 규칙 중 PR에서 기계로 확인할 수 있는 것.
// 규칙과 설계: docs/phases/05-process-check.md, 검사 6은 docs/phases/17-review-after-change-check.md,
// 검사 7·8(TDD)은 docs/phases/27-tdd.md
//
//   CI:   node scripts/check-process.mjs --event "$GITHUB_EVENT_PATH"
//   로컬: pnpm check:process [--base origin/main] [--body-file pr.md] [--draft] [--skip-red-run]
//
// 검사 함수는 입력(커밋 목록, 문서 내용, PR 정보)만 받는 순수 함수다. git과 이벤트 JSON은 진입점에서만 읽는다.
// 보안: PR 제목·설명·브랜치 이름은 외부 입력이라 셸을 거치지 않는다 (execFileSync + 인자 배열).

import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { expectedTestPath, findTestFor, isTddTarget, isTestFile } from './tdd-target.mjs'

export const COMMIT_TYPES = ['feat', 'fix', 'refactor', 'docs', 'chore', 'style', 'ci', 'test']
export const BRANCH_TYPES = ['feat', 'fix', 'setup', 'refactor', 'docs', 'design']

const COMMIT_RE = new RegExp(`^(${COMMIT_TYPES.join('|')})(\\([^)]+\\))?: .+`)
const BRANCH_RE = new RegExp(`^(${BRANCH_TYPES.join('|')})/[0-9]+-[a-z0-9-]+$`)
const PLAN_DOC_RE = /^docs\/(phases|reviews)\//
const PHASE_LINK_RE = /docs\/phases\/\d{2}-[^\s)`'"<>]+?\.md/
const REVIEW_LINK_RE = /docs\/reviews\/\d{2}-[^\s)`'"<>]+?-review\.md/
const ISSUE_RE = /\b(Closes|Refs)\s+#\d+/i
const EXEMPT_RE = /^\s*-\s*Phase:\s*없음(.*)$/m
const RED_RE = /^test(\([^)]+\))?: RED — .+/
const IMPL_RE = /^(feat|fix)(\([^)]+\))?: /

const short = (ref) => (/^[0-9a-f]{40}$/.test(ref) ? ref.slice(0, 7) : ref)

/** 코드 변경: docs/ 아래와 루트의 *.md를 뺀 모든 파일 (설정 파일, .github/ 포함) */
export const isCodeFile = (file) => !file.startsWith('docs/') && !/^[^/]+\.md$/.test(file)

/** 검사 1: 커밋 제목이 `종류(범위): 설명` 형식이다. commits: [{ sha, subject }] */
export function checkCommitMessages(commits) {
  return commits
    .filter((c) => !COMMIT_RE.test(c.subject))
    .map(
      (c) =>
        `\`${short(c.sha)}\` 커밋 제목 "${c.subject}"이(가) 형식에 맞지 않습니다. ` +
        `\`종류(범위): 설명\`으로 고치세요. 종류: ${COMMIT_TYPES.join(', ')}. ` +
        `(git rebase -i 후 force push는 작업 브랜치에서만, 사용자에게 확인 후)`,
    )
}

/** 검사 2: 브랜치 이름이 `<종류>/<이슈번호>-<짧은-설명>`이다. dependabot/ 브랜치는 제외 */
export function checkBranchName(branch) {
  if (branch.startsWith('dependabot/') || BRANCH_RE.test(branch)) return []
  return [
    `브랜치 이름 "${branch}"이(가) 형식에 맞지 않습니다. ` +
      `\`종류/이슈번호-설명\` 형식이어야 합니다 (예: feat/12-story-list). 종류: ${BRANCH_TYPES.join(', ')}`,
  ]
}

/** 검사 3: 계획·리뷰 문서를 바꾼 커밋은 다른 파일을 바꾸지 않는다. commits: [{ sha, files }] */
export function checkPlanDocSeparation(commits) {
  return commits.flatMap((c) => {
    const docs = c.files.filter((f) => PLAN_DOC_RE.test(f))
    const others = c.files.filter((f) => !PLAN_DOC_RE.test(f))
    if (!docs.length || !others.length) return []
    return [
      `\`${short(c.sha)}\`가 계획·리뷰 문서(${docs.join(', ')})와 다른 파일(${others.join(', ')})을 ` +
        `함께 바꿨습니다. 커밋을 나누세요.`,
    ]
  })
}

/** phase 문서의 `- 상태:` 값. 없으면 null */
export function phaseStatus(content) {
  return content?.match(/^- 상태:\s*(.+)$/m)?.[1].trim() ?? null
}

/**
 * 검사 4: 코드를 바꾼 첫 커밋 시점에 phase 문서가 이미 승인되어 있다 (`상태:`가 `계획`이 아님).
 * commits는 오래된 것부터. readAt(sha, path)는 그 커밋 시점의 파일 내용(없으면 null).
 * pastPathsOf(path)는 그 문서의 예전 이름들이다. phase 번호를 옮긴 문서는 그 시점에 예전 이름으로 있다.
 */
export function checkPhaseBeforeCode({ commits, phasePath, readAt, pastPathsOf = () => [] }) {
  const first = commits.find((c) => c.files.some(isCodeFile))
  if (!first) return []
  if (!phasePath) {
    return [
      `코드 변경이 있는데 phase 문서를 찾지 못했습니다. PR 설명에 \`docs/phases/NN-이름.md\`를 적거나, ` +
        `phase가 필요 없는 작은 수정이면 \`- Phase: 없음 — 이유\`를 적으세요.`,
    ]
  }
  const content = [phasePath, ...pastPathsOf(phasePath)]
    .map((path) => readAt(first.sha, path))
    .find((c) => c !== null && c !== undefined)
  const status = phaseStatus(content)
  if (status === null) {
    return [
      `코드 커밋 \`${short(first.sha)}\` 시점에 \`${phasePath}\`가 없거나 \`- 상태:\` 줄이 없습니다. ` +
        `phase 문서를 먼저 승인·커밋하세요.`,
    ]
  }
  if (status.startsWith('계획')) {
    return [
      `코드 커밋 \`${short(first.sha)}\` 시점에 \`${phasePath}\`가 아직 승인되지 않았습니다 (상태: ${status}). ` +
        `phase 문서를 먼저 승인·커밋하세요.`,
    ]
  }
  return []
}

/** PR 설명의 `- Phase: 없음 — 이유` 예외. { exempt, reason } */
export function parseExemption(body) {
  const m = body?.match(EXEMPT_RE)
  if (!m) return { exempt: false, reason: '' }
  return { exempt: true, reason: m[1].replace(/^[\s—–:-]+/, '').trim() }
}

/** PR 설명이 가리키는 phase 문서 경로 */
export const phaseLinkOf = (body) => body?.match(PHASE_LINK_RE)?.[0] ?? null

/** PR 설명이 가리키는 리뷰 문서 경로 */
export const reviewLinkOf = (body) => body?.match(REVIEW_LINK_RE)?.[0] ?? null

/** 검사 5: PR 설명에 이슈, phase 문서, (draft가 아니면) 리뷰 문서 링크가 있다. exists(path)는 head에 파일이 있는지 */
export function checkPrBody({ body, draft, exists }) {
  const errors = []
  if (!ISSUE_RE.test(body)) {
    errors.push('PR 설명에 `Refs #N`(또는 `Closes #N`) 줄이 없습니다. 관련 이슈를 적으세요.')
  }
  const { exempt, reason } = parseExemption(body)
  if (exempt) {
    if (!reason)
      errors.push('`- Phase: 없음` 뒤에 이유를 적으세요 (예: `- Phase: 없음 — 오타 수정`).')
    return errors
  }
  const phase = phaseLinkOf(body)
  if (!phase) {
    errors.push(
      'PR 설명에 phase 문서(`docs/phases/NN-이름.md`)가 없습니다. ' +
        'phase가 필요 없는 작은 수정이면 `- Phase: 없음 — 이유`를 적으세요.',
    )
  } else if (!exists(phase)) {
    errors.push(`PR 설명의 \`${phase}\`가 이 브랜치에 없습니다.`)
  }
  if (!draft) {
    const review = reviewLinkOf(body)
    if (!review) {
      errors.push(
        'PR 설명에 리뷰 문서(`docs/reviews/NN-이름-review.md`)가 없습니다. 리뷰 전이면 draft PR로 두세요.',
      )
    } else if (!exists(review)) {
      errors.push(`PR 설명의 \`${review}\`가 이 브랜치에 없습니다.`)
    }
  }
  return errors
}

/**
 * 검사 6: PR이 링크한 리뷰 문서가 이 PR에서 바뀌었고, 마지막 변경(계획·리뷰 문서 밖)보다 뒤에 바뀌었다.
 * 이미 끝난 리뷰 문서를 링크해서 리뷰 없이 머지하는 것을 막는다 (docs/phases/17-review-after-change-check.md).
 * commits는 오래된 것부터. 충돌을 푼 머지 커밋도 들어온다(merge: true, files는 충돌을 풀며 손댄 파일).
 * reviewPath는 PR 설명의 리뷰 문서 경로. 머지 커밋: docs/phases/18-merge-resolution-check.md
 */
export function checkReviewAfterChanges({ commits, reviewPath }) {
  const reviewAt = commits.findLastIndex((c) => c.files.includes(reviewPath))
  if (reviewAt === -1) {
    return [
      `\`${reviewPath}\`가 이 PR에서 바뀌지 않았습니다. 이 PR의 리뷰 계획과 결과를 적으세요. ` +
        `이미 끝난 리뷰 문서를 쓰면 이 PR의 절을 더하세요.`,
    ]
  }
  const changeAt = commits.findLastIndex((c) => c.files.some((f) => !PLAN_DOC_RE.test(f)))
  if (changeAt > reviewAt) {
    const { sha, merge } = commits[changeAt]
    return [
      `\`${short(sha)}\`${merge ? '(충돌을 푼 머지)' : ''} 이후의 변경이 \`${reviewPath}\`에 기록되지 않았습니다. ` +
        `리뷰 문서에 그 변경을 확인한 결과를 적으세요.`,
    ]
  }
  return []
}

/** RED 커밋: `test(범위): RED — 설명` */
export const isRedCommit = (c) => RED_RE.test(c.subject)

// RED 커밋에 들어갈 수 있는 파일: 제품 코드 테스트와, 작업 절차 스크립트의 테스트(node:test).
const SCRIPT_TEST_RE = /^scripts\/[^/]+\.test\.mjs$/
const isRedFile = (f) => isTestFile(f) || SCRIPT_TEST_RE.test(f)

/**
 * 검사 7: TDD 대상 파일을 바꾼 feat·fix보다 앞에 RED 커밋이 있다. RED 커밋은 테스트 파일만 바꾼다.
 * PR이 바꾼 TDD 대상 파일 중 PR 끝에 남은 것에는 대응 테스트가 있다 (refactor·chore로 바꿨어도).
 * commits는 머지가 아닌 커밋, 오래된 것부터. headFiles는 PR 끝 시점의 `src/` 파일 목록.
 */
export function checkRedBeforeImpl({ commits, headFiles }) {
  const errors = []
  const firstImpl = commits.findIndex((c) => IMPL_RE.test(c.subject) && c.files.some(isTddTarget))
  if (firstImpl !== -1 && !commits.slice(0, firstImpl).some(isRedCommit)) {
    const { sha, files } = commits[firstImpl]
    errors.push(
      `\`${short(sha)}\`가 TDD 대상(${files.filter(isTddTarget).join(', ')})을 바꾸는데 그보다 앞에 RED 커밋이 없습니다. ` +
        `실패하는 테스트를 먼저 쓰고 \`test(범위): RED — 설명\`으로 테스트 파일만 커밋한 뒤 구현하세요.`,
    )
  }
  for (const c of commits.filter(isRedCommit)) {
    const others = c.files.filter((f) => !isRedFile(f))
    if (others.length) {
      errors.push(
        `RED 커밋 \`${short(c.sha)}\`이 테스트 파일만 바꿔야 하는데 ${others.join(', ')}도 바꿨습니다. 커밋을 나누세요.`,
      )
    }
  }
  const touched = [...new Set(commits.flatMap((c) => c.files))].filter(isTddTarget)
  for (const file of touched) {
    if (headFiles.includes(file) && !findTestFor(file, headFiles)) {
      errors.push(
        `\`${file}\`을(를) 바꿨는데 대응 테스트가 없습니다. \`${expectedTestPath(file)}\`에 테스트를 두세요.`,
      )
    }
  }
  return errors
}

/**
 * 검사 8: RED 커밋의 테스트가 그 커밋 시점에 실제로 실패한다.
 * runRedTests(sha, files)는 그 커밋을 꺼내 테스트 파일들을 돌린 결과 { failed, output }.
 */
export function checkRedFails({ commits, runRedTests }) {
  return commits.filter(isRedCommit).flatMap((c) => {
    const tests = c.files.filter(isRedFile)
    if (!tests.length) {
      return [
        `RED 커밋 \`${short(c.sha)}\`에 돌릴 테스트 파일이 없습니다 (테스트를 지우기만 한 커밋).`,
      ]
    }
    const { failed, output } = runRedTests(c.sha, tests)
    if (failed) return []
    return [
      `\`${short(c.sha)}\`는 RED 커밋인데 테스트가 통과합니다 (${tests.join(', ')}). ` +
        `구현보다 먼저 쓴 테스트인지, 바꿀 동작을 확인하는지 보세요. ` +
        `지금 동작을 고정하는 테스트면 \`RED —\` 없이 \`test(범위): 설명\`으로 쓰세요.` +
        (output ? `\n${output}` : ''),
    ]
  })
}

/**
 * 여덟 검사를 묶어 실행한다. commits는 머지 커밋을 포함한다(merge: true). 검사 1~4는 머지가 아닌 커밋만 본다.
 * pr이 null이면(로컬, PR 설명 없음) 검사 5·6을 건너뛰고, 검사 4의 phase 문서는 `- 브랜치:` 줄이 현재 브랜치인 문서로 찾는다(findPhaseForBranch).
 */
export function runChecks({
  commits,
  branch,
  pr,
  readAt,
  exists,
  findPhaseForBranch,
  pastPathsOf,
  headFiles = [],
  runRedTests = null,
}) {
  const results = []
  const add = (name, errors) => results.push({ name, errors })
  // 검사 1~4는 머지가 아닌 커밋만 본다. 머지 커밋(충돌 해결)은 검사 6만 본다
  const plain = commits.filter((c) => !c.merge)

  add('1. 커밋 메시지', checkCommitMessages(plain))
  if (pr?.author === 'dependabot[bot]')
    return { results, notes: ['Dependabot PR: 검사 1만 합니다.'] }

  const notes = []
  add('2. 브랜치 이름', checkBranchName(branch))
  add('3. 계획 문서와 코드 분리', checkPlanDocSeparation(plain))

  const { exempt, reason } = parseExemption(pr?.body)
  if (exempt) {
    notes.push(`phase 없이 머지되는 PR입니다: ${reason || '(이유 없음)'}`)
  } else {
    const phasePath = pr ? phaseLinkOf(pr.body) : findPhaseForBranch(branch)
    add(
      '4. phase 승인이 코드보다 먼저',
      checkPhaseBeforeCode({ commits: plain, phasePath, readAt, pastPathsOf }),
    )
    // 예외 PR은 동작이 바뀌지 않는 수정이라는 정의라서 검사 7·8도 건너뛴다
    add('7. RED가 구현보다 먼저', checkRedBeforeImpl({ commits: plain, headFiles }))
    if (runRedTests) add('8. RED가 실제로 실패', checkRedFails({ commits: plain, runRedTests }))
    else notes.push('RED 커밋을 돌리지 않아 검사 8을 건너뜁니다 (--skip-red-run).')
  }

  if (!pr) {
    notes.push('PR 설명이 없어 검사 5·6을 건너뜁니다 (--body-file로 넘길 수 있음).')
    return { results, notes }
  }
  add('5. PR 설명', checkPrBody({ body: pr.body ?? '', draft: pr.draft, exists }))

  // 리뷰 문서 링크가 없거나 파일이 없으면 검사 5가 이미 실패한다. 같은 원인으로 두 번 실패하지 않게 건너뛴다.
  const reviewPath = reviewLinkOf(pr.body)
  if (pr.draft) notes.push('draft PR이라 검사 6을 건너뜁니다.')
  else if (!exempt && reviewPath && exists(reviewPath))
    add('6. 리뷰가 마지막 변경 뒤에', checkReviewAfterChanges({ commits, reviewPath }))

  return { results, notes }
}

// ── 진입점: git과 이벤트 JSON에서 입력을 모은다 ─────────────────────

function git(args, stderr = 'inherit') {
  return execFileSync('git', args, {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', 'pipe', stderr],
  }).trim()
}

// 없을 수도 있는 파일을 묻는 호출: 실패는 null, git의 오류 출력은 숨긴다
function tryGit(args) {
  try {
    return git(args, 'ignore')
  } catch {
    return null
  }
}

const lines = (out) => [...new Set(out.split('\n').filter(Boolean))]

// { sha, subject, files, merge }. 오래된 것부터, 머지 커밋 포함.
// 머지 커밋의 files는 충돌을 풀며 손댄 파일만이다 (자동 머지 결과와 다른 파일, --remerge-diff). 충돌 없는 머지는 빈 목록.
function collectCommits(base, head) {
  const rows = git(['rev-list', '--reverse', '--parents', `${base}..${head}`])
    .split('\n')
    .filter(Boolean)
  return rows.map((row) => {
    const [sha, ...parents] = row.split(' ')
    const merge = parents.length > 1
    const files = merge
      ? git(['show', '--remerge-diff', '--format=', '--name-only', sha])
      : git(['diff-tree', '--root', '--no-commit-id', '--name-only', '-r', sha])
    return { sha, subject: git(['show', '-s', '--format=%s', sha]), files: lines(files), merge }
  })
}

// 검사 8: RED 커밋을 작업 트리 밖(임시 worktree)에 꺼내 그 테스트 파일만 돌린다.
// 제품 코드 테스트는 vitest, 스크립트 테스트는 node --test로 돌리고, 둘 다 실패해야 실패로 본다.
// 의존성은 지금 레포의 node_modules를 그대로 이어 붙인다 (RED와 구현 사이에 의존성을 바꾸면 결과가 다를 수 있음).
// pnpm이 worktree 안에서 의존성을 다시 설치하면, 이어 붙인 링크를 통해 원본 node_modules의 링크를 임시 경로로
// 다시 걸어서 worktree를 지운 뒤 원본의 링크가 끊긴다. 그래서 vitest는 node로 직접 실행하고, 테스트가 부르는
// pnpm(예: 훅 테스트의 pnpm exec eslint)도 다시 설치하지 않도록 실행 전 의존성 확인을 끈다.
export const RED_TEST_ENV = { ...process.env, pnpm_config_verify_deps_before_run: 'false' }

export function runRedTests(sha, files) {
  const dir = mkdtempSync(join(tmpdir(), 'check-red-'))
  const run = (command, args) => {
    try {
      const output = execFileSync(command, args, {
        cwd: dir,
        env: RED_TEST_ENV,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      })
      return { failed: false, output: tail(output) }
    } catch (error) {
      return { failed: true, output: tail(`${error.stdout ?? ''}${error.stderr ?? ''}`) }
    }
  }
  try {
    git(['worktree', 'add', '--detach', '--quiet', dir, sha], 'ignore')
    symlinkSync(join(REPO, 'node_modules'), join(dir, 'node_modules'), 'dir')
    const vitestBin = join(dir, 'node_modules', 'vitest', 'vitest.mjs')
    const srcTests = files.filter(isTestFile)
    const scriptTests = files.filter((f) => SCRIPT_TEST_RE.test(f))
    const runs = [
      ...(srcTests.length ? [run(process.execPath, [vitestBin, 'run', ...srcTests])] : []),
      ...(scriptTests.length ? [run(process.execPath, ['--test', ...scriptTests])] : []),
    ]
    return {
      failed: runs.every((r) => r.failed),
      output: runs.map((r) => r.output).join('\n'),
    }
  } finally {
    tryGit(['worktree', 'remove', '--force', dir])
    rmSync(dir, { recursive: true, force: true })
  }
}

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..')

const tail = (text, n = 15) => text.trim().split('\n').slice(-n).join('\n')

function parseArgs(argv) {
  const args = { base: 'origin/main', head: 'HEAD' }
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i]
    if (key === '--draft') args.draft = true
    else if (key === '--skip-red-run') args.skipRedRun = true
    else if (key.startsWith('--'))
      args[key.slice(2).replace(/-(\w)/g, (_, c) => c.toUpperCase())] = argv[++i]
  }
  return args
}

function main() {
  const args = parseArgs(process.argv.slice(2))
  let base, head, branch, pr

  if (args.event) {
    const event = JSON.parse(readFileSync(args.event, 'utf8'))
    const p = event.pull_request
    if (!p) {
      console.log('PR 이벤트가 아니라 작업 절차 검사를 건너뜁니다.')
      return
    }
    base = p.base.sha
    head = p.head.sha
    branch = p.head.ref
    pr = { body: p.body ?? '', draft: Boolean(p.draft), author: p.user?.login }
  } else {
    base = args.base
    head = args.head
    branch = tryGit(['branch', '--show-current']) || ''
    pr = args.bodyFile
      ? { body: readFileSync(args.bodyFile, 'utf8'), draft: Boolean(args.draft), author: null }
      : null
  }

  const readAt = (sha, path) => tryGit(['show', `${sha}:${path}`])
  const exists = (path) => tryGit(['cat-file', '-e', `${head}:${path}`]) !== null
  const findPhaseForBranch = (name) => {
    const files = (tryGit(['ls-tree', '--name-only', head, 'docs/phases/']) ?? '').split('\n')
    return (
      files.find(
        (f) => /\/\d{2}-.*\.md$/.test(f) && readAt(head, f)?.includes(`- 브랜치: \`${name}\``),
      ) ?? null
    )
  }

  // git의 이름 변경 기록에서 이 문서의 예전 이름들 (지금 이름 제외)
  const pastPathsOf = (path) => {
    const names = (tryGit(['log', '--follow', '--name-only', '--format=', head, '--', path]) ?? '')
      .split('\n')
      .filter(Boolean)
    return [...new Set(names)].filter((name) => name !== path)
  }

  const commits = collectCommits(base, head)
  const headFiles = lines(tryGit(['ls-tree', '-r', '--name-only', head, 'src/']) ?? '')
  const { results, notes } = runChecks({
    commits,
    branch,
    pr,
    readAt,
    exists,
    findPhaseForBranch,
    pastPathsOf,
    headFiles,
    runRedTests: args.skipRedRun ? null : runRedTests,
  })

  const merges = commits.filter((c) => c.merge).length
  console.log(
    `작업 절차 검사: ${branch} (${commits.length}개 커밋${merges ? `, 그중 머지 ${merges}개` : ''}, ${short(base)}..${short(head)})`,
  )
  for (const note of notes) console.log(`ℹ ${note}`)
  let failed = 0
  for (const { name, errors } of results) {
    if (!errors.length) {
      console.log(`✔ ${name}`)
      continue
    }
    failed += errors.length
    console.log(`✖ ${name}`)
    for (const e of errors) console.log(`  - ${e}`)
  }
  if (failed) {
    console.log(`\n작업 절차 검사 실패 (${failed}건). 규칙: CLAUDE.md "작업 순서", "Git"`)
    process.exitCode = 1
  } else {
    console.log('\n작업 절차 검사 통과')
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main()
