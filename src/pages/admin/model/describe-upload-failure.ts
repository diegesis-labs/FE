import { ApiError, describeError } from '@/shared/api'

import type { BundleIssue } from './types'

export type UploadFailure = {
  title: string
  description?: string
  /** 422 `BUNDLE_INVALID`일 때 고쳐야 할 오류. 그 밖에는 빈 목록 */
  issues: BundleIssue[]
}

function isBundleIssue(value: unknown): value is BundleIssue {
  if (typeof value !== 'object' || value === null) return false
  const { file, line_no, reason } = value as Record<string, unknown>
  return (
    typeof file === 'string' &&
    typeof reason === 'string' &&
    (line_no === undefined || line_no === null || typeof line_no === 'number')
  )
}

/** 계약과 다른 항목도 고칠 오류일 수 있으므로 빼지 않고 받은 그대로 보여 준다. */
function readIssues(body: unknown): BundleIssue[] {
  if (typeof body !== 'object' || body === null) return []
  const { detail } = body as Record<string, unknown>
  return Array.isArray(detail)
    ? detail.map((item: unknown) =>
        isBundleIssue(item) ? item : { file: '', reason: JSON.stringify(item) },
      )
    : []
}

/**
 * 업로드 실패를 화면에 보여 줄 안내로 바꾼다. `describeError`는 조회용이라 모든 실패에 쓸 수 없다.
 * 응답을 받지 못했거나 5xx면 이미 저장됐을 수 있으므로 실패했다고 말하지 않는다 (Phase 22).
 */
export function describeUploadFailure(error: unknown): UploadFailure {
  if (!(error instanceof ApiError) || error.status === 408 || error.status >= 500) {
    return {
      title: '적재 결과를 확인하지 못했습니다',
      description: '이미 저장됐을 수 있습니다. 다시 올리기 전에 BE 담당자에게 확인해 주세요.',
      issues: [],
    }
  }
  if (error.status === 401 || error.status === 403) {
    const { title, description } = describeError(error)
    return { title, description, issues: [] }
  }
  // BE에 닿기 전에 거절된 413에는 code가 없으므로 상태로 구분한다.
  if (error.status === 413) {
    return {
      title: '묶음이 너무 큽니다',
      description: '저장된 내용은 없습니다. 파일 크기를 줄여 다시 올려 주세요.',
      issues: [],
    }
  }
  if (error.code === 'BUNDLE_INVALID') {
    const issues = readIssues(error.body)
    return {
      title: '묶음이 규격에 맞지 않습니다',
      description:
        issues.length > 0
          ? '저장된 내용은 없습니다. 오류를 고쳐 다시 올려 주세요.'
          : '저장된 내용은 없습니다. 오류 목록을 받지 못했으니 BE 담당자에게 확인해 주세요.',
      issues,
    }
  }
  return {
    title: '묶음을 올리지 못했습니다',
    // BE 형식이 아닌 응답의 메시지(`API 요청 실패 (404)`)는 보여 주지 않는다.
    description: error.code ? error.message : '잠시 뒤 다시 시도해 주세요.',
    issues: [],
  }
}
