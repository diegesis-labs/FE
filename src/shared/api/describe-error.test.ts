import { describe, expect, it } from 'vitest'

import { ApiError } from './client'
import { describeError } from './describe-error'

const apiError = (status: number, code?: string) =>
  new ApiError(status, code ? { code, message: 'BE 문구' } : 'not json')

describe('describeError', () => {
  it('401은 로그인 안내', () => {
    expect(describeError(apiError(401, 'NOT_AUTHENTICATED'))).toMatchObject({
      title: '로그인이 필요합니다',
      retryable: false,
    })
  })

  it.each([
    ['NOT_ALLOWED', '테스트 참가자만 쓸 수 있습니다'],
    ['ADMIN_ONLY', '관리자만 쓸 수 있습니다'],
    ['ORIGIN_MISMATCH', '요청을 처리하지 못했습니다'],
    [undefined, '접근할 수 없습니다'],
  ])('403 %s는 코드별 제목', (code, title) => {
    expect(describeError(apiError(403, code))).toMatchObject({ title, retryable: false })
  })

  it('404는 화면이 준 notFound, 없으면 failed, 그것도 없으면 기본 제목', () => {
    const e = apiError(404, 'NOT_FOUND')
    expect(describeError(e, { notFound: '책을 찾을 수 없습니다', failed: 'x' }).title).toBe(
      '책을 찾을 수 없습니다',
    )
    expect(describeError(e, { failed: '책을 불러오지 못했습니다' }).title).toBe(
      '책을 불러오지 못했습니다',
    )
    expect(describeError(e).title).toBe('찾을 수 없습니다')
  })

  it('그 밖의 상태는 다시 시도할 수 있고, BE message를 설명에 쓰지 않는다', () => {
    const d = describeError(apiError(500, 'INTERNAL_ERROR'), { failed: '책을 불러오지 못했습니다' })
    expect(d).toEqual({
      title: '책을 불러오지 못했습니다',
      description: '잠시 뒤 다시 시도해 주세요.',
      retryable: true,
    })
  })

  it('ApiError가 아니면(네트워크 실패) 서버 연결 실패', () => {
    expect(describeError(new TypeError('Failed to fetch'))).toMatchObject({
      title: '서버에 연결하지 못했습니다',
      retryable: true,
    })
  })
})
