// 제품 코드 테스트 설정 (docs/phases/27-tdd.md). vite.config.ts를 그대로 합쳐 `@/` 별칭과 플러그인을 같이 쓴다.
import { defineConfig, mergeConfig } from 'vitest/config'

import viteConfig from './vite.config.ts'

export default defineConfig((env) =>
  mergeConfig(viteConfig(env), {
    test: {
      environment: 'jsdom',
      // scripts/*.test.mjs(node:test)는 pnpm test:scripts가 돌린다. 여기서는 src/만 본다.
      include: ['src/**/*.test.{ts,tsx}'],
      setupFiles: ['./vitest.setup.ts'],
      restoreMocks: true,
      unstubGlobals: true,
      unstubEnvs: true,
    },
  }),
)
