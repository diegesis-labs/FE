# Phase 31: 운영 주소 하나로 모으기

- 상태: 완료
- 선행 phase: 없음 (`origin/main`에서 시작)
- 관련 이슈: [#70](https://github.com/diegesis-labs/FE/issues/70)
- 브랜치: `fix/70-canonical-host`
- 계획 커밋: `39c8c34`
- 구현 커밋: `4c1d028`, 문서 `5e1e150`
- 리뷰 문서: [31-canonical-host-review.md](../reviews/31-canonical-host-review.md)

## 목표

운영 FE의 두 Cloud Run 주소 가운데 어느 쪽으로 들어와도 BE 설정과 같은 주소 하나에서 쓰게 한다. 다른 주소로 들어오면 같은 경로와 쿼리를 유지한 채 운영 주소로 보낸다. 그래서 로그인이 처음부터 한 번에 된다.

## 배경

Cloud Run이 `diegesis-fe`에 주소를 두 개 붙인다.

- A: `https://diegesis-fe-872555598631.asia-northeast3.run.app` (지금 README와 architecture.md 5장이 운영 주소로 적은 주소)
- B: `https://diegesis-fe-fcfmer236q-du.a.run.app`

BE의 운영 설정은 모두 B를 기준으로 한다 (BE INFRA.md 3.5절, CONFIGURATION.md의 `FRONTEND_URL`).

- `FRONTEND_URL` = B. Google이 로그인 결과를 돌려보내는 주소는 `FRONTEND_URL` 뒤에 `/api/auth/google/callback`을 붙여 만든다.
- 상태를 바꾸는 요청은 `Origin`이 `FRONTEND_URL`과 같아야 받는다 (BE API.md 2.4절).
- 음원 버킷의 CORS는 `FRONTEND_URL`과 `http://localhost:5173`만 허용한다 (BE INFRA.md 3.3절).

그래서 A로 들어오면 아래 문제가 생긴다 (2026-12-08 확인).

1. **로그인이 한 번 꼭 실패한다.** A에서 로그인을 누르면 state 쿠키가 A에 심긴다. Google은 B로 돌려보내고, B에는 그 쿠키가 없다. BE 로그에는 `로그인 실패: state 쿠키가 없음`이 남는다. 실패하면 `FRONTEND_URL/login?error=LOGIN_FAILED`, 곧 B로 가므로 두 번째 시도는 성공한다. 12-01부터 12-08까지의 BE 요청 로그에서 이 순서(5ms 만에 실패하는 callback → login → 1초 걸려 성공하는 callback)가 매번 반복된다.
2. 로그아웃, 묶음 적재 같은 POST는 `403 ORIGIN_MISMATCH`를 받는다.
3. 서명된 음원 주소를 Web Audio로 받으면 버킷 CORS에 막힌다.

A를 운영 주소로 맞추려면 BE의 `FRONTEND_URL` 비밀값, Google 콘솔의 돌아올 주소, R2 버킷 CORS를 함께 바꿔야 한다. 고칠 곳이 FE 밖에 셋이고 BE 문서도 B를 적고 있으므로, FE가 B로 맞춘다. Cloud Run은 기본 주소 둘 가운데 하나만 끌 수 없어서(`--no-default-url`은 둘 다 끈다) nginx에서 보낸다.

회의 결정과는 관계없다. 최신 개발팀 회의(2026-12-03)는 페이지 뷰와 글자 크기를 다뤘다.

## 범위

### 하는 것

- nginx: 요청의 `Host`가 "다른 주소" 목록에 있으면 `302`로 운영 주소의 같은 경로·쿼리로 보낸다. `/api/`를 포함한 모든 경로가 대상이다.
- 운영 주소와 다른 주소는 Cloud Run 환경 변수로 준다 (`BE_ORIGIN`과 같은 방식). 값이 비어 있으면 아무것도 보내지 않는다. 그래서 로컬 컨테이너와 데모 모드는 지금과 같다.
- 값이 잘못되면(스킴 없음, 경로 포함, 운영 주소가 다른 주소 목록에도 있음) 컨테이너가 뜨지 않게 한다. 조용히 무한 리디렉션되는 것보다 배포 실패가 낫다.
- 배포한 뒤 `gcloud run services update`로 환경 변수 두 개를 넣는다.
- 문서: README의 배포 주소, architecture.md 5장의 운영 주소·예전 주소 설명·PR 미리보기 주소·"BE 연결", 3장 컨테이너 설명에 새 환경 변수를 더한다.

### 하지 않는 것

- BE 설정, Google 콘솔, R2 CORS는 바꾸지 않는다.
- PR 미리보기 주소(`pr-<번호>---…`)는 보내지 않는다. 두 형식 모두 200으로 열리고, 미리보기는 데모 모드라 로그인과 관계없다. 목록에는 정확한 호스트 이름만 적으므로 태그 주소는 걸리지 않는다.
- 도메인 구입과 연결은 하지 않는다.
- `src/` 코드는 바꾸지 않는다.

## 설계

### FSD 배치

`src/`를 바꾸지 않는다.

| 위치                                            | 만들거나 바꿀 것                                                                                    |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `deploy/nginx/41-canonical-host.sh` (새 파일)   | `CANONICAL_ORIGIN`, `ALIAS_HOSTS`를 검사하고 `/etc/nginx/canonical-hosts.conf`에 map 항목을 쓴다    |
| `deploy/nginx/templates/diegesis.conf.template` | `map $host $diegesis_canonical_origin { default ""; include …; }`, server 맨 앞에서 값이 있으면 302 |
| `Dockerfile`                                    | 새 스크립트를 `/docker-entrypoint.d/`에 복사                                                        |
| `README.md`, `docs/architecture.md`             | 운영 주소를 B로, 새 환경 변수 설명                                                                  |

### 환경 변수

| 이름               | 뜻                                                                       | 운영 값                                            |
| ------------------ | ------------------------------------------------------------------------ | -------------------------------------------------- |
| `CANONICAL_ORIGIN` | 운영 주소. `https://호스트` 꼴, 경로 없음. BE `FRONTEND_URL`과 같아야 함 | `https://diegesis-fe-fcfmer236q-du.a.run.app`      |
| `ALIAS_HOSTS`      | 운영 주소로 보낼 호스트 이름. 공백으로 여럿                              | `diegesis-fe-872555598631.asia-northeast3.run.app` |

둘 중 하나라도 비어 있으면 map 파일을 빈 채로 두고 아무것도 보내지 않는다.

### 상태 코드

`302`를 쓴다. `301`은 브라우저가 오래 기억한다. 나중에 도메인을 사거나 운영 주소를 A로 바꾸면 기억된 A→B와 새 B→A가 맞물려 돌 수 있다. 사람이 다시 들어올 때 한 번 더 거치는 비용은 작다.

### API

바뀌지 않는다.

### 화면과 상태

화면은 바뀌지 않는다. A로 들어온 사용자는 주소창이 B로 바뀐다.

### 새 의존성

없음.

## 테스트 계획

TDD 대상(`src/`의 `.ts`)을 바꾸지 않는다. 동작은 컨테이너를 띄워 확인한다.

| 확인할 동작                           | 방법                                                                                        |
| ------------------------------------- | ------------------------------------------------------------------------------------------- |
| 다른 주소 → 운영 주소, 경로·쿼리 유지 | `docker run -e CANONICAL_ORIGIN=… -e ALIAS_HOSTS=…` 후 `curl -H 'Host: <A>' /login?error=x` |
| 운영 주소, 그 밖의 호스트는 그대로    | 같은 컨테이너에 `Host: <B>`, `Host: localhost`로 200                                        |
| `/api/`도 보낸다                      | `Host: <A>`로 `/api/me` → 302                                                               |
| 값이 비면 보내지 않는다               | 환경 변수 없이 띄워 `Host: <A>`로 200                                                       |
| 잘못된 값이면 뜨지 않는다             | `CANONICAL_ORIGIN=diegesis.example`, 경로 포함, 운영 호스트가 목록에도 있는 경우            |
| 운영에서 로그인이 한 번에 된다        | 배포·환경 변수 반영 후 A에서 로그인 시작, BE 로그에 `state 쿠키가 없음`이 없다              |

## 작업 단계

- [x] 1. `41-canonical-host.sh`와 nginx 템플릿, Dockerfile
- [x] 2. 로컬 컨테이너로 위 표의 앞 다섯 줄 확인
- [x] 3. README, architecture.md 고치기
- [x] 4. `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm test`, `pnpm test:scripts`
- [x] 5. 머지·배포 뒤 `gcloud run services update diegesis-fe --update-env-vars=CANONICAL_ORIGIN=…,ALIAS_HOSTS=…` (사용자 확인 후)
- [x] 6. 운영에서 A로 들어가 B로 가는지, 로그인이 한 번에 되는지 확인

## 완료 기준

- [x] `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm test`, `pnpm test:scripts`가 통과한다.
- [x] 로컬 컨테이너에서 다른 주소로 온 요청이 운영 주소의 같은 경로·쿼리로 302된다. `/api/`도 같다.
- [x] 운영 주소, `localhost`, 목록에 없는 호스트는 그대로 200이다.
- [x] 환경 변수가 없으면 지금과 같이 동작한다.
- [x] 잘못된 값이면 컨테이너가 뜨지 않는다.
- [x] README와 architecture.md의 운영 주소가 BE `FRONTEND_URL`(B)과 같다.
- [x] 운영에서 A로 들어가면 B로 가고, A에서 시작한 로그인이 한 번에 된다.

## 위험과 열린 질문

1. 테스트 참가자에게 A 주소를 이미 보냈다면 그 주소도 계속 쓸 수 있다 (B로 간다). 다만 A에 남아 있던 로그인 쿠키는 B로 옮겨지지 않는다. A에서 로그인한 적이 있는 사람은 B에서 한 번 더 로그인한다.
2. 리디렉션은 환경 변수를 넣어야 켜진다. 배포만 하고 값을 넣지 않으면 지금과 같다. 5단계를 빠뜨리지 않도록 PR 설명에도 적는다.
3. 프로젝트나 서비스를 다시 만들면 두 주소가 모두 바뀐다. 그때는 BE `FRONTEND_URL`과 이 두 값을 함께 바꾼다.

## 변경 기록

- 2026-12-08: 작성
- 2026-12-08: 구현 중 nginx 템플릿 맨 앞에 `map_hash_bucket_size 128;`을 더했다. Cloud Run 호스트 이름(약 50자)이 기본 버킷(64)에 들어가지 않아 nginx가 뜨지 않았다. 계획의 동작은 바뀌지 않는다.
- 2026-12-08: 머지(#71) 뒤 운영에 환경 변수를 넣었다. `services update`가 만든 새 리비전은 트래픽을 받지 못했다. 배포가 트래픽을 리비전 이름으로 고정하기 때문이다. 그래서 `update-traffic`으로 옮겼다. architecture.md 5장의 환경 변수 바꾸는 법에 이 단계를 더했다. 운영 확인을 마치고 상태를 `완료`로 바꿨다 (리뷰 문서 5절).
