import { useRef, useState, type AudioHTMLAttributes, type RefObject } from 'react'

import { Button } from '@/shared/ui/button'

type TrackAudioProps = {
  /** 서명된 음원 주소. 받은 그대로 쓴다 (BE docs/API.md 4.7절) */
  src: string
  /** 낭독기가 읽을 플레이어의 이름 */
  label: string
  /** 주소가 만료돼 재생하지 못했을 때 곡 정보를 다시 받는다 */
  onReload: () => void
  isReloading: boolean
  ref?: RefObject<HTMLAudioElement | null>
} & Pick<AudioHTMLAttributes<HTMLAudioElement>, 'onTimeUpdate' | 'onSeeked' | 'onPause'>

/**
 * 관리자 화면의 음원 플레이어. 서명된 주소는 1시간 뒤 만료되므로, 재생에 실패하면 주소를 다시 받는 버튼을 보인다.
 * 실패는 그 주소에 묶어 두어서, 새 주소를 받으면 저절로 지워진다.
 */
export function TrackAudio({ src, label, onReload, isReloading, ref, ...events }: TrackAudioProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const ownRef = useRef<HTMLAudioElement>(null)
  const audioRef = ref ?? ownRef
  const failed = failedSrc === src

  const reload = () => {
    if (isReloading) return
    // 새 주소를 받으면 이 안내와 버튼이 사라진다. 포커스가 <body>로 떨어지지 않게 플레이어로 옮겨 둔다.
    audioRef.current?.focus()
    onReload()
  }

  return (
    <div className="space-y-3">
      <audio
        ref={audioRef}
        src={src}
        controls
        preload="metadata"
        aria-label={label}
        onError={() => setFailedSrc(src)}
        className="w-full"
        {...events}
      />
      {failed && (
        <div role="alert" className="space-y-3 bg-muted p-4">
          <p className="font-medium text-destructive">음원을 불러오지 못했습니다</p>
          <p className="text-sm text-muted-foreground">
            음원 주소는 받은 뒤 1시간이 지나면 쓸 수 없습니다. 주소를 다시 받아도 안 되면 저장소에
            음원 파일이 있는지 확인해 주세요.
          </p>
          <Button variant="outline" aria-disabled={isReloading} onClick={reload}>
            {isReloading ? '음원 주소를 받는 중' : '음원 주소를 다시 받기'}
          </Button>
        </div>
      )}
    </div>
  )
}
