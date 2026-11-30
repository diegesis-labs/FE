# Review 23: CSP와 목 API 운영 분리

- 대상 phase: [23-fe-security-hardening.md](../phases/23-fe-security-hardening.md)
- 리뷰 대상: 브랜치 `setup/51-security-hardening`, 기준 커밋 `0ce4a31` (phase의 구현 커밋)
- 리뷰 계획 커밋: (1절까지 쓰고 커밋·푸시한 해시)
- 작성일: 2026-11-30
- 결과: 진행 중

## 1. 리뷰 계획

### 1.1 변경 요약

`git diff f7dc22f..0ce4a31` 기준. phase 계획과 다른 점은 없다.

- `deploy/nginx/snippets/csp.conf`(새 파일), `deploy/nginx/templates/diegesis.conf.template`: 화면 응답에 CSP를 붙이고, `/mockServiceWorker.js`를 따로 처리한다
- `scripts/csp-hash.test.mjs`(새 파일): `index.html`의 인라인 스크립트와 CSP의 해시를 비교하고, `script-src`에 다른 출처가 없는지 검사한다
- `Dockerfile`: 목을 끈 이미지에서 `mockServiceWorker.js`를 지운다
- `cloudbuild.yaml`: `_VITE_API_MOCK` 기본값을 `'false'`로 바꾼다
- `src/app/mocks/enable-mocking.ts`: 목을 끈 배포 빌드에서 예전 목 서비스 워커와 `diegesis-mock*` 값을 지운다
- `docs/architecture.md`, `README.md`, `.env.example`: 실제 배포 설정에 맞춘다. architecture.md 5장의 "BE가 생기면"을 "BE 연결"로 바꿨다

### 1.2 완료 기준 확인 방법

이미지는 `0ce4a31`을 `git archive`로 풀어서 새로 빌드한다. CSP 위반은 콘솔과 `ReportingObserver`(`csp-violation`, `buffered: true`)로 본다.

| #   | 완료 기준                                                                                                                     | 확인 방법                                                                                                                                                                                                                                                                                  | 결과 |
| --- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---- |
| 1   | `format:check`, `lint`, `typecheck`, `build`, `test:scripts` 통과                                                             | 다섯 명령과 `check:process` 실행. PR의 CI `check` 결과                                                                                                                                                                                                                                     |      |
| 2   | `/`, `/login`, `/books/<id>`에 CSP와 기존 보안 헤더 4개가 있고, `/mockServiceWorker.js`와 `/api/`에는 nginx가 CSP를 안 붙인다 | 두 이미지에 `curl -D -`로 요청하고, CSP를 phase 문서의 정책과 한 글자씩 비교                                                                                                                                                                                                               |      |
| 3   | 목을 켠 이미지에서 책 목록, 리더, 로그인, 관리자 화면, 시트에 CSP 위반이 없고 글꼴이 로드된다                                 | Chrome으로 다섯 화면을 열고 위반과 `document.fonts`의 상태 확인. 서비스 워커가 화면을 제어하는 상태에서 본다                                                                                                                                                                               |      |
| 4   | 목을 끈 이미지의 로그인 화면에 위반이 없고 글꼴이 로드되며, 로그인 버튼이 `/api/auth/google/login`으로 간다                   | Chrome으로 화면을 열고 버튼을 누른다. BE가 없으므로 이동한 주소까지만 본다                                                                                                                                                                                                                 |      |
| 5   | 저장된 다크 테마가 첫 화면부터 적용된다                                                                                       | React가 테마를 적용하지 않도록 앱 JS를 뺀 `index.html` 사본을 컨테이너에 두고 연다. 시스템이 다크일 때 저장값이 `light`면 `.dark`가 없고 `dark`면 있는지 본다                                                                                                                              |      |
| 6   | 허용하지 않은 인라인 스크립트를 CSP가 막는다                                                                                  | 화면에 인라인 `<script>`와 `onerror` 속성을 넣어 실행되지 않고 위반이 기록되는지 본다                                                                                                                                                                                                      |      |
| 7   | 인라인 스크립트를 한 글자 바꾸면 `test:scripts`가 실패한다                                                                    | 임시 폴더의 사본에서 공백 하나를 더하고 `csp-hash.test.mjs` 실행                                                                                                                                                                                                                           |      |
| 8   | 목을 끈 이미지: `/mockServiceWorker.js`는 404, JS에 MSW 코드와 목 데이터가 없다. 목을 켠 이미지: 200이고 목이 동작한다        | `curl`, 이미지의 JS에서 `setupWorker`, `onUnhandledFrame`, `운수 좋은 날` 검색                                                                                                                                                                                                             |      |
| 9   | 같은 주소에서 목을 켠 이미지를 연 뒤 끈 이미지를 열면 목 워커와 `diegesis-mock*` 값은 없어지고 `diegesis-theme`은 남는다      | 이미지만 바꾸면 MSW가 페이지를 닫을 때 스스로 해제한 것인지 우리 코드가 지운 것인지 알 수 없다. 그래서 앱이 없는 빈 페이지에서 목 워커와 다른 워커(`/other/sw.js`)를 등록한다. 앱이 없는 페이지로 옮겨도 둘 다 남는지 본 다음, 워커 파일을 404로 만들고 앱을 연다. 목 워커만 없어져야 한다 |      |
| 10  | `_VITE_API_MOCK`을 주지 않은 Cloud Build는 목을 끄고 빌드한다. PR 미리보기는 데모 모드다                                      | `cloudbuild.yaml`의 기본값과 `gcloud builds triggers list`의 값 확인. PR 미리보기 주소에서 데모 모드와 CSP 헤더 확인                                                                                                                                                                       |      |
| 11  | BE 레포, GCP 설정, `.github/`, `package.json`, `pnpm-lock.yaml`이 바뀌지 않았다                                               | `git diff --stat origin/main...HEAD`, BE 레포의 `git status`. GCP는 읽기만 했고 트리거 값이 작업 전과 같은지 확인                                                                                                                                                                          |      |

### 1.3 공통 확인 항목

| 영역   | 확인할 것                                             | 확인 방법                                                                      | 결과 |
| ------ | ----------------------------------------------------- | ------------------------------------------------------------------------------ | ---- |
| FSD    | 레이어와 슬라이스 규칙을 지킨다                       | `pnpm lint`(steiger). 바뀐 `src/` 파일은 `app/mocks/enable-mocking.ts` 하나    |      |
| 디자인 | 화면이 바뀌지 않고 글꼴이 지금과 같다                 | 화면 캡처와 `document.fonts`. 화면 코드와 CSS에 변경이 없는지 diff로 확인      |      |
| 접근성 | 시트가 열리고 Esc로 닫힌다. 다른 화면은 바뀌지 않았다 | CSP를 적용한 이미지에서 시트 열고 닫기                                         |      |
| 상태   | 정리 코드가 실패해도 화면이 뜬다                      | 코드 읽기: `await` 없이 호출하고, 저장소와 서비스 워커의 실패를 따로 잡는지    |      |
| 보안   | 새 의존성이 없다                                      | `package.json`, `pnpm-lock.yaml` diff                                          |      |
| 보안   | 비밀값, 토큰, 이메일이 코드나 커밋에 없다             | `git diff origin/main...HEAD`에서 `secret`, `token`, `password`, `@gmail` 검색 |      |

### 1.4 이번 변경에서 특히 볼 것

- **워커의 CSP**: `/mockServiceWorker.js`에 CSP가 붙지 않는지. 워커가 화면을 제어할 때도 외부 글꼴이 로드되는지
- **`add_header` 상속**: nginx는 `location`에 `add_header`가 있으면 바깥의 헤더를 물려받지 않는다. 새 `location`에 기본 보안 헤더가 빠지지 않았는지
- **다른 서비스 워커**: 정리 코드가 이름이 다른 워커를 해제하지 않는지
- **목 키 목록**: `enable-mocking.ts`의 키가 `handlers.ts`, `session.ts`의 키와 모두 같은지 (import 하지 않고 따로 적었다)
- **해시 테스트의 빈틈**: 해시가 여러 개거나 없어도 맞게 비교하는지. `script-src`에 `'unsafe-inline'`이나 외부 주소를 넣으면 실패하는지
- **Dockerfile**: `VITE_API_MOCK`을 주지 않거나 빈 값이어도 워커 파일을 지우는지
- **문서**: 바뀐 제목("BE 연결")을 가리키는 곳이 현재 문서에 모두 반영됐는지. 트리거 값과 `BE_ORIGIN` 설명이 실제와 같은지

## 2. 발견 사항

| #   | 심각도 | 위치 | 내용 | 조치 |
| --- | ------ | ---- | ---- | ---- |

## 3. 확인 못 한 것

## 4. 결론
