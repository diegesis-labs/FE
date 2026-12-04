import { useId, useRef, useState, type SubmitEvent } from 'react'

import { Button } from '@/shared/ui/button'

import { useUploadBundle } from '../api/use-upload-bundle'
import { checkBundleFile } from '../model/bundle-file'
import type { BundleUploadResponse } from '../model/types'
import { UploadFailureNotice } from './UploadFailureNotice'
import { UploadSuccess } from './UploadSuccess'

/** 적재가 끝났을 때 낭독기가 읽을 한 줄 */
function successStatus(result: BundleUploadResponse) {
  if (result.bundle_type === 'music') {
    return `곡 ${result.music.track_count}개를 적재했습니다. 선곡에 바로 쓰입니다.`
  }
  const added =
    result.book.version_no === 1 ? '새 책으로 추가했습니다.' : '기존 책의 새 버전으로 적재했습니다.'
  return `${added} 독자에게 바로 보입니다.`
}

export function BundleUploader() {
  const id = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const { latest, isUploading, upload } = useUploadBundle()

  const selectFile = (file: File | null) => setFileError(file ? checkBundleFile(file) : null)

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isUploading) return
    const file = inputRef.current?.files?.[0] ?? null
    const problem = checkBundleFile(file)
    setFileError(problem)
    if (problem || !file) {
      inputRef.current?.focus()
      return
    }
    // 고친 zip을 같은 이름으로 다시 고를 수 있게, 성공하든 실패하든 선택한 파일을 비운다.
    upload(file, () => {
      if (inputRef.current) inputRef.current.value = ''
    })
  }

  const status = isUploading
    ? '검증하고 저장하는 중입니다. 끝날 때까지 이 페이지를 벗어나지 마세요.'
    : latest?.data
      ? successStatus(latest.data)
      : ''

  return (
    <section aria-labelledby={`${id}-title`} className="space-y-6">
      <div className="space-y-2">
        <h2 id={`${id}-title`} className="font-display text-xl">
          묶음 올리기
        </h2>
        <p id={`${id}-help`} className="text-muted-foreground">
          책 묶음과 음악 묶음을 올릴 수 있습니다. 올리면 바로 쓰이고, 이미 있는 책이나 곡은 새
          버전이 됩니다. 음악 묶음은 음원 파일을 저장소에 먼저 올린 뒤에 올려 주세요. 30MB 이하의
          zip 파일만 올릴 수 있습니다.
        </p>
      </div>

      <form onSubmit={submit} noValidate className="space-y-4">
        <div className="space-y-2">
          <label htmlFor={`${id}-file`} className="block text-xs">
            묶음 파일
          </label>
          <input
            ref={inputRef}
            id={`${id}-file`}
            type="file"
            accept=".zip"
            disabled={isUploading}
            aria-invalid={fileError !== null}
            aria-describedby={`${id}-help ${id}-error`}
            onChange={(event) => selectFile(event.target.files?.[0] ?? null)}
            className="block h-11 w-full border border-control-border bg-background px-4 py-2.5 file:me-3 file:cursor-pointer file:border-0 file:bg-transparent file:p-0 file:font-medium file:underline disabled:bg-muted aria-invalid:border-destructive"
          />
          <p id={`${id}-error`} role="alert" className="text-destructive">
            {fileError}
          </p>
        </div>
        {/* 누른 뒤에도 포커스를 잃지 않도록 disabled 대신 aria-disabled를 쓴다. 중복 업로드는 submit에서 막는다. */}
        <Button type="submit" aria-disabled={isUploading}>
          {isUploading ? '올리는 중' : '올리기'}
        </Button>
      </form>

      <div className="space-y-4">
        {/* 낭독기가 바뀐 내용을 읽도록 비어 있을 때도 남겨 둔다. */}
        <p role="status" className="font-medium">
          {status}
        </p>
        {!isUploading && latest?.variables && (
          <p className="wrap-anywhere text-muted-foreground">올린 파일: {latest.variables.name}</p>
        )}
        {/* 새로 올릴 때마다 복사 상태가 처음으로 돌아가도록 key를 준다. */}
        {!isUploading && latest?.data && (
          <UploadSuccess key={latest.submittedAt} result={latest.data} />
        )}
        {!isUploading && latest?.error && (
          <UploadFailureNotice key={latest.submittedAt} error={latest.error} />
        )}
      </div>
    </section>
  )
}
