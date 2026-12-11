import { apiClient } from '@/shared/api'

import type { PositionRequest, PositionResponse } from '../model/types'

/**
 * 위치 알림 (BE docs/API.md 4.7절). 화면의 문장 범위와 지금 재생 중인 후보를 알리고, 곡을 어떻게 할지 받는다.
 *
 * TanStack Query로 캐시하지 않는다. 부를 때마다 BE에 선곡 기록이 남고,
 * 보낼 순간은 사용자 동작(쪽 넘김, 설정 확정, 구간 끝)이 정한다 (Phase 33 "위치 알림은 정한 순간에 보내는 요청이다").
 */
export function notifyPosition(bookId: string, body: PositionRequest) {
  return apiClient.post<PositionResponse>(`/books/${encodeURIComponent(bookId)}/position`, body)
}
