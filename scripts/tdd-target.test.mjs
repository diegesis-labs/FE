// TDD 대상 판정(scripts/tdd-target.mjs) 테스트. Claude Code 훅과 작업 절차 검사 7이 같은 판정을 쓴다.
// 규칙: docs/phases/27-tdd.md "TDD 대상"
// 실행: pnpm test:scripts

import assert from 'node:assert/strict'
import { describe, test } from 'node:test'

import { expectedTestPath, findTestFor, isTddTarget, isTestFile } from './tdd-target.mjs'

describe('isTddTarget', () => {
  for (const path of [
    'src/pages/book-reader/lib/paginate.ts',
    'src/pages/book-reader/model/use-reader.ts',
    'src/entities/book/api/book-queries.ts',
    'src/shared/api/client.ts',
    'src/shared/lib/dom/use-media-query.ts',
    'src/app/router/auth-redirect.ts',
    'src/app/api/query-client.ts',
    'src/main.ts',
  ]) {
    test(`대상: ${path}`, () => assert.equal(isTddTarget(path), true))
  }

  for (const [path, why] of [
    ['src/pages/book-reader/ui/BookReaderPage.tsx', '.tsx는 이번 phase에서 대상이 아님'],
    ['src/main.tsx', '.tsx'],
    ['src/entities/book/index.ts', 'public API'],
    ['src/entities/book/model/types.ts', '타입 선언'],
    ['src/entities/book/model/admin-types.ts', '타입 선언'],
    ['src/vite-env.d.ts', '타입 선언'],
    ['src/pages/book-reader/lib/paginate.test.ts', '테스트 자신'],
    ['src/pages/book-reader/lib/paginate.spec-helper.test.ts', '테스트 자신'],
    ['src/app/mocks/handlers.ts', '개발용 가짜 BE'],
    ['src/app/mocks/fixtures/books.ts', '개발용 가짜 BE'],
    ['src/shared/config/routes.ts', '상수'],
    ['src/shared/config/index.ts', '상수'],
    ['src/shared/lib/utils.ts', 'shadcn cn'],
    ['scripts/check-process.mjs', 'src/ 밖'],
    ['vite.config.ts', 'src/ 밖'],
    ['src/app/styles/index.css', '.ts 아님'],
  ]) {
    test(`대상 아님: ${path} (${why})`, () => assert.equal(isTddTarget(path), false))
  }

  test('Windows 경로 구분자도 같은 판정', () => {
    assert.equal(isTddTarget('src\\pages\\book-reader\\lib\\paginate.ts'), true)
    assert.equal(isTddTarget('src\\entities\\book\\index.ts'), false)
  })
})

describe('isTestFile', () => {
  for (const path of ['src/a/b.test.ts', 'src/a/B.test.tsx', 'src/a/b.edge.test.ts']) {
    test(`테스트: ${path}`, () => assert.equal(isTestFile(path), true))
  }
  for (const path of ['src/a/b.ts', 'src/a/test.ts', 'scripts/check-process.test.mjs']) {
    test(`테스트 아님: ${path}`, () => assert.equal(isTestFile(path), false))
  }
})

describe('findTestFor', () => {
  const target = 'src/pages/book-reader/lib/paginate.ts'

  test('같은 폴더의 <이름>.test.ts', () => {
    assert.equal(
      findTestFor(target, ['src/pages/book-reader/lib/paginate.test.ts']),
      'src/pages/book-reader/lib/paginate.test.ts',
    )
  })

  test('같은 폴더의 <이름>.test.tsx, <이름>.*.test.ts', () => {
    assert.ok(findTestFor(target, ['src/pages/book-reader/lib/paginate.test.tsx']))
    assert.ok(findTestFor(target, ['src/pages/book-reader/lib/paginate.anchor.test.ts']))
  })

  test('다른 폴더의 같은 이름 테스트는 세지 않는다', () => {
    assert.equal(findTestFor(target, ['src/pages/admin/lib/paginate.test.ts']), null)
    assert.equal(findTestFor(target, ['src/pages/book-reader/paginate.test.ts']), null)
  })

  test('이름이 앞부분만 같은 테스트는 세지 않는다', () => {
    assert.equal(findTestFor(target, ['src/pages/book-reader/lib/paginate-old.test.ts']), null)
    assert.equal(findTestFor(target, ['src/pages/book-reader/lib/paginatex.test.ts']), null)
  })

  test('테스트가 없으면 null', () => {
    assert.equal(findTestFor(target, []), null)
  })
})

describe('expectedTestPath', () => {
  test('같은 폴더의 <이름>.test.ts', () => {
    assert.equal(expectedTestPath('src/shared/api/client.ts'), 'src/shared/api/client.test.ts')
  })
})
