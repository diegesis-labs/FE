// index.html의 인라인 스크립트와 CSP(deploy/nginx/snippets/csp.conf)의 해시가 같은지 본다 (Phase 23).
// 스크립트는 공백 하나만 바뀌어도 해시가 달라지고, 해시가 다르면 브라우저가 실행을 막는다.
// 실행: node --test scripts/csp-hash.test.mjs

import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const repo = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (...path) => readFileSync(join(repo, ...path), 'utf8')

/** src가 없는 <script>의 CSP 해시. 주석 안의 <script>는 세지 않는다 */
function inlineScriptHashes(html) {
  const scripts = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)
  return [...scripts]
    .filter(([, attributes]) => !/\bsrc\s*=/i.test(attributes))
    .map(([, , body]) => `sha256-${createHash('sha256').update(body, 'utf8').digest('base64')}`)
}

function scriptSrc(conf) {
  const csp = conf.match(/^add_header Content-Security-Policy "([^"]*)" always;$/m)?.[1]
  assert.ok(csp, 'csp.conf에서 Content-Security-Policy 헤더를 찾지 못했습니다.')
  const directive = csp
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith('script-src '))
  assert.ok(directive, 'CSP에 script-src가 없습니다.')
  return directive.split(/\s+/).slice(1)
}

const sources = scriptSrc(read('deploy', 'nginx', 'snippets', 'csp.conf'))

test('index.html의 인라인 스크립트 해시가 CSP의 해시와 같다', () => {
  const expected = inlineScriptHashes(read('index.html'))
  const actual = sources.filter((s) => s.startsWith("'sha256-")).map((s) => s.slice(1, -1))
  assert.deepEqual(
    actual.toSorted(),
    expected.toSorted(),
    'index.html의 인라인 스크립트를 바꿨다면 deploy/nginx/snippets/csp.conf의 해시도 바꾸세요.',
  )
})

/**
 * 우리 파일·해시 밖에서 허용하는 스크립트 주소. 하나씩 이유와 phase를 적는다.
 * - https://sdk.scdn.co: Spotify Web Playback SDK (phase 34). Spotify가 직접 올리는 주소라 누구나 파일을 올릴 수 있는 CDN이 아니다.
 */
const ALLOWED_SCRIPT_HOSTS = ['https://sdk.scdn.co']

test('script-src는 우리 파일과 해시, 정한 주소만 허용한다', () => {
  const others = sources.filter((s) => s !== "'self'" && !s.startsWith("'sha256-"))
  assert.deepEqual(others.toSorted(), ALLOWED_SCRIPT_HOSTS.toSorted())
})
