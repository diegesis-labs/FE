import { describe, expect, it } from 'vitest'

import { keyToDirection, shouldIgnoreKey } from './keyboard'

describe('keyToDirection', () => {
  it.each([
    ['ArrowRight', false, 1],
    ['PageDown', false, 1],
    [' ', false, 1],
    ['ArrowLeft', false, -1],
    ['PageUp', false, -1],
    [' ', true, -1],
    ['Enter', false, null],
    ['a', false, null],
  ] as const)('%j (shift %s) → %s', (key, shiftKey, expected) => {
    expect(keyToDirection({ key, shiftKey })).toBe(expected)
  })
})

describe('shouldIgnoreKey', () => {
  const on = (html: string) => {
    document.body.innerHTML = html
    return document.body.firstElementChild
  }

  it('입력창·편집 영역에서는 모든 키를 양보한다', () => {
    expect(shouldIgnoreKey({ key: 'ArrowRight', target: on('<input />') })).toBe(true)
    expect(shouldIgnoreKey({ key: 'ArrowRight', target: on('<textarea></textarea>') })).toBe(true)
    expect(shouldIgnoreKey({ key: 'ArrowRight', target: on('<select></select>') })).toBe(true)
    const editable = on('<div contenteditable="true"></div>') as HTMLElement
    // jsdom은 isContentEditable을 계산하지 않는다.
    Object.defineProperty(editable, 'isContentEditable', { value: true })
    expect(shouldIgnoreKey({ key: ' ', target: editable })).toBe(true)
  })

  it('버튼·링크에서 Space는 양보하고 화살표는 가로챈다', () => {
    expect(shouldIgnoreKey({ key: ' ', target: on('<button></button>') })).toBe(true)
    expect(shouldIgnoreKey({ key: ' ', target: on('<a href="#x"></a>') })).toBe(true)
    expect(shouldIgnoreKey({ key: 'ArrowRight', target: on('<button></button>') })).toBe(false)
  })

  it('그 밖의 요소나 요소가 아닌 대상은 가로챈다', () => {
    expect(shouldIgnoreKey({ key: ' ', target: on('<div></div>') })).toBe(false)
    expect(shouldIgnoreKey({ key: ' ', target: null })).toBe(false)
  })
})
