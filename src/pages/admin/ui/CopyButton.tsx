import { useState } from 'react'

import { Button } from '@/shared/ui/button'

type CopyButtonProps = {
  text: string
  children: string
}

const MESSAGE = {
  idle: '',
  copied: '복사했습니다.',
  failed: '복사하지 못했습니다. 목록을 직접 선택해 복사해 주세요.',
}

export function CopyButton({ text, children }: CopyButtonProps) {
  const [status, setStatus] = useState<keyof typeof MESSAGE>('idle')

  const copy = async () => {
    try {
      // HTTPS나 localhost가 아니면 clipboard가 없어서 여기서 실패한다.
      await navigator.clipboard.writeText(text)
      setStatus('copied')
    } catch {
      setStatus('failed')
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button variant="outline" size="sm" onClick={() => void copy()}>
        {children}
      </Button>
      <p role="status" className="text-xs">
        {MESSAGE[status]}
      </p>
    </div>
  )
}
