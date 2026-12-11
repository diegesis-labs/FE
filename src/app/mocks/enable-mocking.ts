/**
 * VITE_API_MOCK=true 일 때 MSW 목 API를 켠다. 개발 서버와 배포 빌드(데모 모드, Phase 10) 모두.
 * Vite가 빌드 때 이 값을 문자열로 바꿔 넣으므로, 값이 없으면 아래 동적 import가 번들에서 빠진다.
 */
export async function enableMocking() {
  if (import.meta.env.VITE_API_MOCK !== 'true') {
    // 첫 화면이 늦어지지 않게 끝나기를 기다리지 않는다. 개발 서버에서는 목 시나리오 값을 남겨 둔다.
    if (import.meta.env.PROD) void cleanUpMocking()
    return
  }

  const { worker } = await import('./browser')
  // 목 핸들러가 없는 요청(폰트, 다른 API 등)은 실제 네트워크로 보낸다.
  await worker.start({ onUnhandledFrame: 'bypass' })
  // Web Playback SDK 대신 가짜 재생기를 둔다 (Phase 34).
  const { installFakeSpotifySdk } = await import('./spotify')
  installFakeSpotifySdk()
}

// session.ts, handlers.ts, books.ts가 쓰는 키. 목 코드가 운영 번들에 들어가지 않게 import 하지 않고 적는다.
// books.ts의 읽은 위치(Phase 33), spotify.ts의 연결 상태(Phase 34)도 여기에 둔다.
const MOCK_STORAGE_KEYS = [
  'diegesis-mock',
  'diegesis-mock-session',
  'diegesis-mock-role',
  'diegesis-mock-last-position',
  'diegesis-mock-spotify',
]
const MOCK_WORKER_PATH = '/mockServiceWorker.js'

/**
 * 예전 데모 모드가 브라우저에 남긴 값과 서비스 워커를 지운다 (Phase 23).
 * 저장소나 서비스 워커를 못 쓰는 브라우저에서도 화면은 떠야 하므로 실패는 무시한다.
 */
async function cleanUpMocking() {
  try {
    for (const key of MOCK_STORAGE_KEYS) localStorage.removeItem(key)
  } catch {
    // 저장소를 못 써도 서비스 워커는 정리한다.
  }

  try {
    const registrations = await navigator.serviceWorker.getRegistrations()
    await Promise.all(registrations.filter(isMockWorker).map((r) => r.unregister()))
  } catch {
    // 다음에 화면을 열 때 다시 시도한다.
  }
}

function isMockWorker({ active, waiting, installing }: ServiceWorkerRegistration) {
  return [active, waiting, installing].some(
    (worker) => worker && new URL(worker.scriptURL).pathname === MOCK_WORKER_PATH,
  )
}
