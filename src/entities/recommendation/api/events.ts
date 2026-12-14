import { apiClient } from '@/shared/api'

import type { PlaybackEventRequest } from '../model/types'

/**
 * 반응 기록 (BE docs/API.md 4.8절). 후보 하나에 재생 시작·끝, 좋아요, 싫어요를 남긴다.
 *
 * 보내고 잊는다. 실패해도(없는 기록 404, 네트워크) 재생과 화면에 영향을 주지 않으므로 던지지 않는다 (Phase 38).
 * 위치는 BE가 0 이상의 정수만 받아서 내림하고 0 아래는 0으로 맞춘다.
 */
export async function sendPlaybackEvent(
  recommendationId: string,
  event: PlaybackEventRequest,
): Promise<void> {
  try {
    await apiClient.post(`/recommendations/${encodeURIComponent(recommendationId)}/events`, {
      type: event.type,
      position_ms: Math.max(0, Math.floor(event.position_ms)),
    })
  } catch {
    // 반응을 남기지 못해도 읽기는 계속한다.
  }
}
