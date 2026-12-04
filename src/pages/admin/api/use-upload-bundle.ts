import {
  useMutation,
  useMutationState,
  useQueryClient,
  type MutationState,
} from '@tanstack/react-query'

import { adminBookKeys, bookKeys } from '@/entities/book'
import { adminTrackKeys } from '@/entities/track'
import { apiClient } from '@/shared/api'

import type { BundleUploadResponse } from '../model/types'

const uploadKey = ['admin', 'upload-bundle'] as const

/** 책 묶음이나 음악 묶음을 올린다 (BE docs/API.md 4.9절). BE는 검증과 저장을 모두 마친 뒤에 응답한다. */
export function useUploadBundle() {
  const queryClient = useQueryClient()
  // 화면을 나갔다가 돌아와도 진행 상태와 마지막 결과가 보이게, 이 화면의 mutation이 아니라 앱 전체의 캐시에서 읽는다.
  const latest = useMutationState({
    filters: { mutationKey: uploadKey },
    select: (m) => m.state as MutationState<BundleUploadResponse, Error, File>,
  }).at(-1)

  const { mutate } = useMutation({
    mutationKey: uploadKey,
    mutationFn: (file: File) => {
      const body = new FormData()
      body.append('file', file)
      return apiClient.post<BundleUploadResponse>('/admin/bundles', body)
    },
    // 기본값은 오프라인이면 멈췄다가 다시 연결될 때 보낸다. 모르는 사이에 올라가지 않도록 바로 보내고 다시 시도하지 않는다.
    networkMode: 'always',
    retry: false,
    onSuccess: () => {
      // 챕터 본문은 staleTime이 무한이라, 남겨 두면 새 버전의 책 정보와 옛 본문이 섞일 수 있다.
      queryClient.removeQueries({ queryKey: bookKeys.all, type: 'inactive' })
      // 기다리지 않는다. 책을 다시 불러오는 일이 적재 성공 안내를 늦추거나 실패로 바꾸면 안 된다.
      void queryClient.invalidateQueries({ queryKey: bookKeys.all })
      // 관리자의 책 목록과 버전 목록에도 새 버전이 보여야 한다. 저장된 버전의 내용은 바뀌지 않지만 함께 다시 받는다.
      void queryClient.invalidateQueries({ queryKey: adminBookKeys.all })
      // 음악 묶음이면 곡 목록과 곡의 버전 목록이 바뀐다. 묶음의 종류와 관계없이 함께 다시 받는다.
      void queryClient.invalidateQueries({ queryKey: adminTrackKeys.all })
    },
  })

  /** 진행 중인 업로드가 없을 때만 보낸다. 화면이 다시 그려지기 전에 또 눌러도 한 번만 나간다. */
  const upload = (file: File, onSettled: () => void) => {
    if (queryClient.isMutating({ mutationKey: uploadKey }) > 0) return
    mutate(file, { onSettled })
  }

  return { latest, isUploading: latest?.status === 'pending', upload }
}
