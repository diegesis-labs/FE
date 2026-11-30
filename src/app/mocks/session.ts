// 목 API의 로그인 상태. 실제 BE의 쿠키 대신 localStorage에 둔다.
// 값이 없으면 로그인한 상태로 본다. 그래서 데모 모드는 처음부터 책 목록이 보인다.
const SESSION_KEY = 'diegesis-mock-session'

// 목 사용자의 역할. 'admin'일 때만 관리자다. 공개된 데모에 관리자 화면이 보이지 않도록 기본은 user다 (Phase 22).
const ROLE_KEY = 'diegesis-mock-role'

export function isMockAdmin() {
  return localStorage.getItem(ROLE_KEY) === 'admin'
}

export function isMockLoggedIn() {
  return localStorage.getItem(SESSION_KEY) !== 'out'
}

export function setMockLoggedIn(loggedIn: boolean) {
  if (loggedIn) localStorage.removeItem(SESSION_KEY)
  else localStorage.setItem(SESSION_KEY, 'out')
}
