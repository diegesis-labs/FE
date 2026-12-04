import { useState, type AudioHTMLAttributes, type Ref } from 'react'

import { Button } from '@/shared/ui/button'

type TrackAudioProps = {
  /** 서명된 음원 주소. 받은 그대로 쓴다 (BE docs/API.md 4.7절) */
  src: string
  /** 낭독기가 읽을 플레이어의 이름 */
  label: string
  /** 주소가 만료돼 재생하지 못했을 때 곡 정보를 다시 받는다 */
  onReload: () => void
  isReloading: boolean
  ref?: Ref<HTMLAudioElement>
} & Pick<AudioHTMLAttributes<HTMLAudioElement>, 'onTimeUpdate' | 'onSeeked' | 'onPause'>

/**
 * 관리자 화면의 음원 플레이어. 주소가 바뀌면 실패 상태를 지우도록 부르는 쪽에서 `key={src}`를 준다.
 * 서명된 주소는 1시간 뒤 만료되므로, 재생에 실패하면 주소를 다시 받는 버튼을 보인다.
 */
export function TrackAudio({ src, label, onReload, isReloading, ref, ...events }: TrackAudioProps) {
  const [failed, setFailed] = useState(false)

  return (
    <div className="space-y-3">
      <audio
        ref={ref}
        src={src}
        controls
        preload="metadata"
        aria-label={label}
        onError={() => setFailed(true)}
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
          <Button
            variant="outline"
            aria-disabled={isReloading}
            onClick={() => isReloading || onReload()}
          >
            {isReloading ? '음원 주소를 받는 중' : '음원 주소를 다시 받기'}
          </Button>
        </div>
      )}
    </div>
  )
}
