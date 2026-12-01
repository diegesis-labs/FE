import type { BundleIssue, IgnoredField, NormalizedEmbedding } from './types'

/** 파일을 가리킬 수 없는 오류(`file`이 빈 문자열)는 묶음 전체의 문제다. */
export const fileLabel = (file: string) => file || '묶음 전체'

/** 오류를 파일별로 묶는다. 파일과 오류의 순서는 BE가 준 순서를 따른다. */
export function groupByFile(issues: BundleIssue[]) {
  const groups = new Map<string, BundleIssue[]>()
  for (const issue of issues) {
    const group = groups.get(issue.file)
    if (group) group.push(issue)
    else groups.set(issue.file, [issue])
  }
  return [...groups].map(([file, items]) => ({ file, issues: items }))
}

/** 복사할 글. 한 줄에 오류 하나: `scenes.jsonl:7 이유` */
export function issuesToText(issues: BundleIssue[]) {
  return issues
    .map(({ file, line_no, reason }) => {
      const line = typeof line_no === 'number' ? `:${line_no}` : ''
      return `${fileLabel(file)}${line} ${reason}`
    })
    .join('\n')
}

/** 복사할 글. 한 줄에 필드 하나: `scenes.jsonl literary_tags` */
export function ignoredFieldsToText(fields: IgnoredField[]) {
  return fields.map(({ file, field }) => `${fileLabel(file)} ${field}`).join('\n')
}

/** 복사할 글. 한 줄에 파일 하나: `scene_embeddings.muq-mulan.parquet 12개` */
export function normalizedEmbeddingsToText(embeddings: NormalizedEmbedding[]) {
  return embeddings.map(({ file, count }) => `${fileLabel(file)} ${count}개`).join('\n')
}
