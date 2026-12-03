// 모든 테스트 파일보다 먼저 실행된다 (vitest.config.ts setupFiles).
import '@testing-library/jest-dom/vitest'

import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// 전역 API(globals)를 켜지 않으므로 Testing Library의 자동 정리가 걸리지 않는다. 직접 정리한다.
afterEach(() => {
  cleanup()
})
