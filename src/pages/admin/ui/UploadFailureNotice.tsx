import { describeUploadFailure } from '../model/describe-upload-failure'
import { fileLabel, groupByFile, issuesToText } from '../model/bundle-issues'
import { CopyButton } from './CopyButton'

/** 파일마다 화면에 보여 줄 오류의 수. 복사할 때는 모두 담는다. */
const VISIBLE_ISSUES = 50

export function UploadFailureNotice({ error }: { error: unknown }) {
  const { title, description, issues } = describeUploadFailure(error)

  return (
    <div className="space-y-6 bg-muted p-6">
      {/* 긴 오류 목록은 낭독기가 한꺼번에 읽지 않도록 alert 밖에 둔다. */}
      <div role="alert" className="space-y-1">
        <p className="font-medium text-destructive">{title}</p>
        {description && <p className="text-muted-foreground">{description}</p>}
      </div>

      {issues.length > 0 && (
        <>
          <CopyButton text={issuesToText(issues)}>{`오류 ${issues.length}개 전체 복사`}</CopyButton>
          {groupByFile(issues).map((group) => (
            <section key={group.file} className="space-y-2">
              <h3 className="font-medium wrap-anywhere">
                {fileLabel(group.file)} ({group.issues.length}개)
              </h3>
              <ul className="space-y-1">
                {group.issues.slice(0, VISIBLE_ISSUES).map((issue, i) => (
                  // 같은 줄에 같은 이유가 또 있을 수 있다. 목록은 바뀌지 않으므로 순서를 key로 쓴다.
                  <li key={i} className="wrap-anywhere">
                    {typeof issue.line_no === 'number' && (
                      <span className="text-muted-foreground">{issue.line_no}번째 줄: </span>
                    )}
                    {issue.reason}
                  </li>
                ))}
              </ul>
              {group.issues.length > VISIBLE_ISSUES && (
                <p className="text-muted-foreground">
                  외 {group.issues.length - VISIBLE_ISSUES}개는 전체 복사로 확인해 주세요.
                </p>
              )}
            </section>
          ))}
        </>
      )}
    </div>
  )
}
