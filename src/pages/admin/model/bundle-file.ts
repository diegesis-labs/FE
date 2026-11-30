// BE의 BUNDLE_MAX_SIZE_MB 기본값(30)에 맞춘다. BE가 더 작게 계산해서 거절하면 413 안내를 보여 준다.
const MAX_SIZE_MB = 30
const MAX_SIZE_BYTES = MAX_SIZE_MB * 1024 * 1024

/** 보내기 전에 파일을 확인한다. 문제가 있으면 화면에 보여 줄 문구, 없으면 null. 묶음의 내용은 BE가 검증한다. */
export function checkBundleFile(file: File | null): string | null {
  if (!file) return '올릴 zip 파일을 선택해 주세요.'
  if (!file.name.toLowerCase().endsWith('.zip')) return 'zip 파일만 올릴 수 있습니다.'
  if (file.size > MAX_SIZE_BYTES) return `${MAX_SIZE_MB}MB 이하의 파일만 올릴 수 있습니다.`
  return null
}
