# Diegesis FE 설계 문서

- 상태: 지금 코드 기준
- 기준: `main` `59f7f98` (phase 26까지)
- 작성일: 2026-11-24 (phase 07 기준 초안), 갱신 2026-12-03
- 같이 볼 문서: [architecture.md](../architecture.md) (기술스택·배포·CI의 결정과 명령), [CLAUDE.md](../../CLAUDE.md) (작업 순서·FSD·코드 규칙), [guardrails.md](../guardrails.md), [design-system.md](../design-system.md)

이 문서는 지금 코드가 **어떻게 맞물려 돌아가는지**를 그림으로 정리한다. 기술스택을 왜 골랐는지, 배포 명령과 설정 값은 architecture.md가 기준이고 여기서는 되풀이하지 않는다. 코드가 바뀌어 그림과 다르면 코드가 맞다. 그림을 고친다.

---

## 1. 요약

Diegesis FE는 테스트 참가자가 Google 계정으로 로그인해 책을 고르고 쪽을 넘기며 읽는 웹 SPA다. 관리자는 같은 앱에서 책 묶음을 올리고, 적재된 내용을 버전별로 본다. BE는 별도 서버이고, FE는 정적 파일을 nginx 컨테이너로 낸다.

| 결정                                            | 내용                                                                                                                |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| SPA + React Router Data mode                    | 6주 MVP. 로그인 확인은 라우트 `loader`가 한다. SEO가 필요해지면 framework mode로 옮길 수 있게 라우트 단위로 나눈다. |
| Feature-Sliced Design                           | 레이어는 위에서 아래로만 import. steiger가 `pnpm lint`에서 검사한다.                                                |
| 서버 상태는 TanStack Query, HTTP는 `fetch` 래퍼 | 모든 요청은 `apiClient` 한 곳을 지난다. 401·403 `NOT_ALLOWED`는 쿼리 캐시가 로그인 화면으로 보낸다.                 |
| 로그인은 BE의 HttpOnly 쿠키                     | FE는 토큰을 다루지 않는다. 같은 출처(`/api`)로만 부르므로 CORS가 없다.                                              |
| BE 없이는 MSW 목                                | 개발 서버와 PR 미리보기는 같은 `apiClient`를 쓰고, 네트워크 단에서 목이 받는다. 운영 번들에는 목 코드가 없다.       |
| 리더 위치는 URL이 기준                          | `?chapter=N&s=M`(보이는 첫 문장 번호). 화면·글자 크기가 바뀌어도 같은 문장으로 돌아온다.                            |
| 책은 버전이 있다                                | 같은 책을 다시 적재하면 `version_no`가 커진다. 챕터 캐시 키에 버전을 넣어 옛 본문과 새 본문이 섞이지 않는다.        |
| 제품 레이어에 Effect·타이머 없음                | 쪽 재기는 ref 콜백, 외부 구독은 `shared/lib` 훅으로 한다.                                                           |

---

## 2. 시스템 맥락

```mermaid
flowchart LR
    reader["👤 테스트 참가자·관리자<br/>브라우저"]

    subgraph gcpfe["☁️ GCP diegesis-front · Cloud Run diegesis-fe"]
        nginx["🌐 nginx<br/>dist/ 정적 파일 · SPA rewrite<br/>CSP · 보안 헤더"]
    end

    subgraph gcpbe["☁️ BE (별도 프로젝트·레포)"]
        api["🔌 REST API<br/>/api/*"]
        openapi["📄 /api/openapi.json"]
    end

    google["🔐 Google OAuth"]

    reader -->|"HTTPS"| nginx
    nginx -->|"/api/* → BE_ORIGIN<br/>같은 출처, HttpOnly 쿠키"| api
    reader -.->|"로그인 버튼: 화면 이동<br/>/api/auth/google/login"| api
    api -.->|"동의 화면"| google
    google -.->|"/api/auth/google/callback"| api
    api -.->|"쿠키 발급 뒤 FRONTEND_URL로"| reader
    openapi -.->|"FE 타입과 손으로 비교"| nginx

    classDef person fill:#FFE4B5,stroke:#333,stroke-width:2px,color:black
    classDef fe fill:#87CEEB,stroke:#333,stroke-width:2px,color:darkblue
    classDef server fill:#90EE90,stroke:#333,stroke-width:2px,color:darkgreen
    classDef ext fill:#E6E6FA,stroke:#333,stroke-width:2px,color:darkblue
    class reader person
    class nginx fe
    class api,openapi server
    class google ext
```

- nginx가 `/api/`를 BE로 넘기므로 브라우저가 보기에 FE와 BE는 한 출처다. 쿠키 로그인이 CORS 없이 동작하고, BE의 출처 확인(`ORIGIN_MISMATCH`)도 통과한다.
- `main` 푸시는 Cloud Build `fe-main`이 운영으로, PR은 `fe-pr`이 `pr-<번호>` 미리보기로 배포한다. 미리보기는 MSW 목으로 동작하는 데모 모드다 (architecture.md 5장).
- 타입은 아직 손으로 쓴다. BE 계약이 바뀌면 `/api/openapi.json`과 FE 타입을 비교해 맞춘다 (phase 24, 25).

---

## 3. 모듈 구조 (FSD)

실제 슬라이스와 그 사이의 실제 import를 그렸다. 화살표는 "import 한다"는 뜻이고 항상 아래 레이어로만 향한다. 모든 슬라이스가 `shared`를 쓰므로 `shared`로 가는 화살표는 대표적인 것만 그렸다.

```mermaid
flowchart TB
    main["🚀 main.tsx<br/>@/app만 import"]

    subgraph app["app: 앱 초기화"]
        appTsx["App.tsx<br/>ThemeProvider · LucideProvider ·<br/>QueryClientProvider · RouterProvider"]
        router["router/<br/>router · auth-redirect · focus-on-navigate"]
        layouts["layouts/<br/>RootLayout · AdminLayout · AppLoading"]
        qc["api/query-client"]
        mocks["🧪 mocks/<br/>MSW 핸들러 · 픽스처 · 목 세션"]
    end

    subgraph pages["pages: 라우트 하나 = 슬라이스 하나"]
        login["login"]
        bookList["book-list"]
        bookReader["book-reader<br/>ui · model · lib"]
        admin["admin<br/>묶음 올리기 · 적재된 책"]
        adminDetail["admin-book · admin-book-version ·<br/>admin-chapter"]
        misc["not-found · route-error"]
    end

    subgraph widgets["widgets"]
        header["header"]
    end

    subgraph features["features"]
        themeToggle["theme-toggle"]
        logout["logout"]
    end

    subgraph entities["entities"]
        book["📚 book<br/>독자·관리자 타입 · 쿼리 · BookCard"]
        user["👤 user<br/>Me · meQuery"]
    end

    subgraph shared["shared: 비즈니스와 무관"]
        sapi["🔌 api<br/>apiClient · ApiError · describeError"]
        slib["lib<br/>dom · theme · format"]
        sui["ui<br/>button · sheet · error-state · table ·<br/>breadcrumb · page-trail"]
        sconfig["config<br/>adminRoutes"]
    end

    main --> appTsx
    appTsx --> router & qc & slib
    router --> layouts
    router --> login & bookList & bookReader & admin & adminDetail & misc
    router --> user
    layouts --> header & user
    qc --> book & sapi
    mocks --> book & user
    header --> themeToggle & logout & user
    login --> themeToggle
    bookReader --> themeToggle & book
    bookList --> book
    admin --> book & sconfig
    adminDetail --> book & sconfig
    book --> sapi
    user --> sapi
    logout --> sapi

    classDef appL fill:#FFE4B5,stroke:#333,stroke-width:2px,color:black
    classDef pageL fill:#87CEEB,stroke:#333,stroke-width:2px,color:darkblue
    classDef widgetL fill:#B0E0E6,stroke:#333,stroke-width:2px,color:darkblue
    classDef featureL fill:#90EE90,stroke:#333,stroke-width:2px,color:darkgreen
    classDef entityL fill:#E6E6FA,stroke:#333,stroke-width:2px,color:darkblue
    classDef sharedL fill:#F5F5F5,stroke:#333,stroke-width:2px,color:black
    class main,appTsx,router,layouts,qc,mocks appL
    class login,bookList,bookReader,admin,adminDetail,misc pageL
    class header widgetL
    class themeToggle,logout featureL
    class book,user entityL
    class sapi,slib,sui,sconfig sharedL
```

눈여겨볼 점:

- **목(`mocks`)이 `app`에 있다.** 목은 `entities`의 타입을 써야 하는데, 모든 레이어를 import 할 수 있는 곳이 `app`뿐이라서다.
- **로그인 확인과 화면 이동은 `app/router`에 있다.** `auth-redirect.ts`가 "어떤 에러면 어디로 보낼지"를 한 곳에서 정하고, `loader`와 `query-client`가 같이 쓴다. `router`와 `query-client`가 서로를 import 하지 않도록 이동 함수는 라우터를 만들 때 넣는다.
- **관리자의 역할 확인은 `AdminLayout` 한 곳**이다. 관리자가 아니면 관리자 API를 부르지 않는다. 최종 권한은 BE가 검사한다 (403 `ADMIN_ONLY`).
- **리더 코드는 거의 다 `pages/book-reader` 안에 있다.** 리더에서만 쓰므로 widgets·features로 쪼개지 않았다. 음악 phase에서 다른 곳도 쓰게 되면 그때 내린다.
- **관리자 조회 타입·쿼리는 `entities/book`에 있다.** 독자용과 같은 책 개념이고, 쿼리 키는 `['admin', 'books', ...]`로 나눠 섞이지 않는다. 업로드(mutation)는 관리자 화면에서만 쓰므로 `pages/admin/api`에 있다.

---

## 4. 앱 시작, 라우팅, 로그인

### 4.1 시작 순서

```mermaid
sequenceDiagram
    autonumber
    participant B as 🌐 브라우저
    participant M as main.tsx
    participant E as enableMocking
    participant W as 🧪 MSW 워커
    participant A as App
    participant R as 라우터 loader

    B->>M: index.html (인라인 스크립트가 먼저 dark 클래스), 번들 로드
    M->>E: enableMocking()
    alt VITE_API_MOCK=true (개발 서버, PR 미리보기)
        E->>W: import('./browser'), worker.start(onUnhandledFrame: bypass)
        W-->>E: 준비됨 (첫 요청부터 목이 받음)
    else 운영 빌드
        E-->>M: 바로 반환. 예전 데모가 남긴 목 저장값과 서비스 워커는 뒤에서 지운다
    end
    Note over M,E: 워커를 못 켜도 console.error만 남기고 렌더는 한다
    M->>A: createRoot.render(StrictMode, App)
    A->>R: getRouter(): 이때 라우터를 만들어 첫 화면 loader가 목이 켜진 뒤에 돈다
    R->>R: requireLogin: GET /api/me
    Note over A,R: loader가 끝날 때까지 AppLoading (빈 바탕)
```

### 4.2 라우트

```mermaid
flowchart LR
    root["🧭 createBrowserRouter<br/>Data mode"]

    root --> rLogin["/login<br/>LoginPage<br/>loader: redirectIfLoggedIn"]
    root --> rMock["/login/mock<br/>목에서만: 목 로그인 켜고 /로"]
    root --> rRoot["/<br/>RootLayout (Header + main)<br/>loader: requireLogin"]
    root --> rReader["/books/:bookId<br/>BookReaderPage, 화면 전체<br/>loader: requireLogin"]

    rRoot --> idx["index<br/>BookListPage"]
    rRoot --> rAdmin["admin<br/>AdminLayout (역할 확인)"]
    rRoot --> star["*<br/>NotFoundPage"]
    rAdmin --> a0["index · AdminPage"]
    rAdmin --> a1["books/:bookId · AdminBookPage"]
    rAdmin --> a2["…/versions/:versionNo · AdminBookVersionPage"]
    rAdmin --> a3["…/chapters/:chapterNo · AdminChapterPage"]
    rReader --> qs["?chapter=N &amp; s=M"]

    rLogin -.->|"ErrorBoundary"| err["⚠️ RouteErrorPage"]
    rRoot -.->|"ErrorBoundary"| err
    rReader -.->|"ErrorBoundary"| err

    classDef route fill:#87CEEB,stroke:#333,stroke-width:2px,color:darkblue
    classDef page fill:#90EE90,stroke:#333,stroke-width:2px,color:darkgreen
    classDef state fill:#E6E6FA,stroke:#333,stroke-width:2px,color:darkblue
    classDef error fill:#FFB6C1,stroke:#DC143C,stroke-width:2px,color:black
    class root,rLogin,rMock,rRoot,rReader,rAdmin route
    class idx,star,a0,a1,a2,a3 page
    class qs state
    class err error
```

- 리더는 `RootLayout` 밖의 최상위 라우트다. 헤더·여백 없이 `h-dvh` 전체를 쓰고 세로 스크롤이 없으며, `<main>`을 스스로 둔다.
- 없는 경로는 `/` 아래 `*`가 받으므로 헤더가 있는 404 화면이 나온다.
- 화면을 옮기면 `focus-on-navigate`가 새 화면의 `h1`에 포커스를 옮기고, 화면마다 `useDocumentTitle`로 문서 제목을 정한다.

### 4.3 로그인 확인

```mermaid
sequenceDiagram
    autonumber
    actor U as 👤 사용자
    participant L as loader requireLogin
    participant Q as ⚡ 쿼리 캐시
    participant S as ⚙️ BE /api/me

    U->>L: 보호된 화면 열기
    L->>Q: ensureQueryData(meQuery, authRedirect: false)
    Q->>S: GET /api/me
    alt 200
        S-->>Q: Me (id, email, display_name, role)
        L-->>U: 화면을 그린다
    else 401
        L-->>U: replace('/login')
    else 403 NOT_ALLOWED (허용 목록 밖)
        L-->>U: replace('/login?error=NOT_ALLOWED')
    else 그 밖 (5xx, 연결 실패)
        L-->>U: 막지 않고 화면으로. 화면의 쿼리가 다시 시도 버튼과 함께 보여 준다
    end
    Note over Q: 쓰는 도중 어느 쿼리·mutation이든 401·403 NOT_ALLOWED를 받으면<br/>QueryCache onError → redirectOnAuthError → /login (내 정보 캐시를 지움)
```

- 로그인 화면의 `loader`(`redirectIfLoggedIn`)는 이미 로그인했으면 `/`로 보낸다. `?error=`가 있으면 안내를 지우지 않기 위해 보내지 않는다.
- 로그인 버튼은 `fetch`가 아니라 화면 이동(`/api/auth/google/login`)이다. 목에서는 MSW가 화면 이동을 가로채지 못하므로 `/login/mock`이 대신한다.
- 로그아웃은 `features/logout`의 `POST /api/auth/logout`이다. 요청 중에는 버튼을 `aria-disabled`로 두고 한 번만 보낸다. 끝나면(실패해도) 로그인 화면으로 옮긴 뒤 쿼리 캐시를 비운다.

---

## 5. 데이터 흐름

### 5.1 요청이 가는 길

```mermaid
flowchart TB
    page["📄 화면 코드<br/>useQuery(xxxQuery()) · useMutation"] --> query["⚡ TanStack Query<br/>캐시 · 재시도 · 로그인 이동"]
    query --> client["🔌 apiClient<br/>shared/api/client.ts"]
    client --> url["URL = VITE_API_BASE_URL 또는 /api + path<br/>JSON 또는 FormData · 쿼리스트링 · credentials: include"]
    url --> env{"어떤 환경?"}

    env -->|"VITE_API_MOCK=true<br/>(pnpm dev, PR 미리보기)"| msw["🧪 MSW 서비스 워커<br/>app/mocks/handlers.ts"]
    env -->|"pnpm dev, 목 꺼짐"| proxy["🔀 Vite 프록시 /api<br/>API_PROXY_TARGET"]
    env -->|"운영"| nginx["🌐 nginx /api/ → BE_ORIGIN"]

    proxy --> local["⚙️ 로컬 BE"]
    nginx --> prod["⚙️ 운영 BE"]

    msw --> scen{"localStorage<br/>diegesis-mock"}
    scen -->|"없음 (normal)"| fx["📚 fixtures/books.json<br/>단편 3편, 400ms 지연"]
    scen -->|"empty · broken"| edge["빈 목록 · 형식이 깨진 응답"]
    scen -->|"unauthorized · not-allowed"| eAuth["401 · 403 NOT_ALLOWED"]
    scen -->|"error · chapter-error"| e500["500 (전체 · 챕터만)"]
    scen -->|"bundle-*"| bundle["업로드 결과<br/>new · invalid · too-large · error · offline"]

    classDef code fill:#87CEEB,stroke:#333,stroke-width:2px,color:darkblue
    classDef decision fill:#FFD700,stroke:#333,stroke-width:2px,color:black
    classDef server fill:#90EE90,stroke:#333,stroke-width:2px,color:darkgreen
    classDef mock fill:#E6E6FA,stroke:#333,stroke-width:2px,color:darkblue
    classDef error fill:#FFB6C1,stroke:#DC143C,stroke-width:2px,color:black
    class page,query,client,url code
    class env,scen decision
    class proxy,local,nginx,prod server
    class msw,fx,edge,bundle mock
    class eAuth,e500 error
```

- 목 핸들러가 없는 요청(글꼴 등)은 워커가 실제 네트워크로 넘긴다 (`bypass`).
- 목의 로그인 상태(`diegesis-mock-session`)와 역할(`diegesis-mock-role`, `admin`일 때만 관리자)도 `localStorage`에 있다. 공개 미리보기에 관리자 화면이 보이지 않게 기본은 `user`다.
- 없는 책·챕터는 시나리오와 상관없이 404 `NOT_FOUND`다.

### 5.2 엔드포인트와 쿼리 키

| 쿼리·mutation                         | 엔드포인트                                             | 키                                                 | 특이 사항                                                                 |
| ------------------------------------- | ------------------------------------------------------ | -------------------------------------------------- | ------------------------------------------------------------------------- |
| `meQuery()` (`entities/user`)         | `GET /me`                                              | `['me']`                                           | 로그인 확인. `loader`는 `authRedirect: false`로 부르고 직접 이동한다      |
| `useLogout()` (`features/logout`)     | `POST /auth/logout`                                    | -                                                  | 실패해도 로그인 화면으로 옮긴 뒤 캐시를 모두 비운다                       |
| `bookListQuery()`                     | `GET /books`                                           | `['books']`                                        | `select`로 `data.books`만                                                 |
| `bookDetailQuery(bookId)`             | `GET /books/{bookId}`                                  | `['books', bookId]`                                | 목차, `version_no`, `last_position`                                       |
| `chapterQuery(bookId, versionNo, no)` | `GET /books/{bookId}/chapters/{no}`                    | `['books', bookId, 'versions', v, 'chapters', no]` | `staleTime: Infinity`. 받은 버전이 다르면 `BookVersionChangedError` (6장) |
| `adminBookListQuery()`                | `GET /admin/books`                                     | `['admin', 'books']`                               | 관리자 조회 키는 독자용과 나눈다                                          |
| `adminBookDetailQuery(bookId)`        | `GET /admin/books/{bookId}`                            | `['admin', 'books', bookId]`                       | 버전 목록                                                                 |
| `adminBookVersionQuery(bookId, v)`    | `GET /admin/books/{bookId}/versions/{v}`               | `[..., 'versions', v]`                             | 챕터별 장면 수, 임베딩 모델                                               |
| `adminChapterQuery(bookId, v, no)`    | `GET /admin/books/{bookId}/versions/{v}/chapters/{no}` | `[..., 'chapters', no]`                            | 본문 + 장면(캡션, 라벨, 언급된 곡)                                        |
| `useUploadBundle()` (`pages/admin`)   | `POST /admin/bundles` (FormData)                       | mutation 키 `['admin', 'upload-bundle']`           | 재시도 없음, `networkMode: 'always'`. 성공하면 책 쿼리를 무효화 (아래)    |

공통 기본값(`app/api/query-client.ts`): `staleTime` 30초, 창 포커스 때 다시 가져오지 않음. 재시도는 한 번까지이고, 4xx(408·429 제외)와 `BookVersionChangedError`는 다시 요청해도 같으므로 재시도하지 않는다.

업로드가 성공하면 쓰지 않는 독자용 책 쿼리를 지우고(`staleTime: Infinity`인 옛 본문이 새 버전 책 정보와 섞이지 않게), 독자용·관리자용 책 쿼리를 무효화한다. 결과는 앱 전체의 mutation 캐시에서 읽어서, 화면을 나갔다 와도 진행 상태와 마지막 결과가 남는다.

### 5.3 성공·실패 처리

```mermaid
sequenceDiagram
    autonumber
    actor U as 👤 독자
    participant P as BookListPage
    participant Q as ⚡ TanStack Query
    participant C as 🔌 apiClient
    participant S as ⚙️ BE 또는 MSW

    U->>P: / 열기
    P->>Q: useQuery(bookListQuery())
    Q-->>P: isPending
    P-->>U: 뼈대 카드 8개 + 낭독용 "불러오는 중" (role=status)
    Q->>C: get('/books')
    C->>S: GET /api/books
    alt 2xx
        S-->>C: books 배열
        C-->>Q: data
        Q-->>P: select 결과 (BookSummary 배열)
        P-->>U: 카드 그리드, 0권이면 빈 안내
    else 401 · 403 NOT_ALLOWED
        C-->>Q: throw ApiError
        Q-->>U: QueryCache onError → 로그인 화면으로
    else 그 밖 4xx (408, 429 제외)
        S-->>C: code, message, detail
        C-->>Q: throw ApiError(status, body)
        Note over Q: 재시도하지 않음
        Q-->>P: isError
        P-->>U: ErrorState (화면이 정한 제목 + 고정 설명)
    else 5xx, 408, 429, 네트워크 실패
        C-->>Q: throw ApiError 또는 TypeError
        Q->>C: 1번 더 시도
        Q-->>P: 그래도 실패하면 isError
        P-->>U: ErrorState + 다시 시도 버튼
    end
```

`describeError(error, titles?)`가 에러를 화면 문구로 바꾼다. **제목은 무엇이 실패했는지 화면이 정하고**(`titles`), 설명은 다음에 할 일을 적은 고정 문구다. BE `message`(`요청한 대상을 찾을 수 없습니다.`)나 BE 형식이 아닌 응답의 `API 요청 실패 (500)`은 보여 주지 않는다 (phase 21).

| 에러                       | 제목                                           | 설명                                          | 다시 시도 |
| -------------------------- | ---------------------------------------------- | --------------------------------------------- | --------- |
| `ApiError` 401             | 로그인이 필요합니다                            | 로그인한 뒤 다시 시도해 주세요.               | 아니오    |
| 403 `NOT_ALLOWED`          | 테스트 참가자만 쓸 수 있습니다                 | 참가 신청한 Google 계정으로 로그인했는지 확인 | 아니오    |
| 403 `ADMIN_ONLY`           | 관리자만 쓸 수 있습니다                        | 관리자 계정으로 로그인해야 쓸 수 있습니다.    | 아니오    |
| 403 `ORIGIN_MISMATCH`      | 요청을 처리하지 못했습니다                     | 페이지를 새로고침한 뒤 다시 시도              | 아니오    |
| 그 밖 403                  | 접근할 수 없습니다                             | 권한이 있는 계정으로 로그인했는지 확인        | 아니오    |
| 404                        | `titles.notFound` (예: 책을 찾을 수 없습니다)  | 주소가 바뀌었거나 없어졌을 수 있습니다.       | 아니오    |
| 그 밖 `ApiError`           | `titles.failed` (예: 책을 불러오지 못했습니다) | 잠시 뒤 다시 시도해 주세요.                   | 예        |
| `fetch` 실패 (`TypeError`) | 서버에 연결하지 못했습니다                     | 잠시 뒤 다시 시도해 주세요.                   | 예        |

업로드 실패는 `describeError`가 아니라 `pages/admin`의 `describeUploadFailure`가 다룬다. 5xx·응답 없음은 이미 저장됐을 수 있어 "실패"라고 말하지 않고, 422 `BUNDLE_INVALID`는 고쳐야 할 오류 목록을 보여 준다.

---

## 6. 도메인 모델

`entities/book/model/types.ts`, `admin-types.ts`, `entities/user/model/types.ts`. BE `docs/API.md` 형식 그대로이고 필드 이름은 snake_case다.

```mermaid
classDiagram
    direction LR

    class Me {
        +string id
        +string email
        +string? display_name
        +UserRole role
    }
    class BookSummary {
        +string id
        +string title
        +string? author
        +string language
        +number chapter_count
    }
    class BookDetail {
        +string id
        +string title
        +string? author
        +string language
        +number version_no
        +ChapterMeta[] chapters
        +ReadingPosition? last_position
    }
    class ChapterMeta {
        +number chapter_no
        +string title
        +number first_sentence_idx
        +number last_sentence_idx
    }
    class ReadingPosition {
        +number chapter_no
        +number first_sentence_idx
    }
    class Chapter {
        +string book_id
        +number version_no
        +number chapter_no
        +string title
        +Paragraph[] paragraphs
    }
    class Paragraph {
        +number paragraph_idx
        +Sentence[] sentences
    }
    class Sentence {
        +number idx
        +string text
    }

    BookDetail "1" *-- "1..*" ChapterMeta : 목차
    BookDetail "1" o-- "0..1" ReadingPosition : null이면 처음 읽음
    Chapter "1" *-- "1..*" Paragraph
    Paragraph "1" *-- "1..*" Sentence
    ChapterMeta ..> Chapter : chapter_no로 본문 요청
```

- `Me.role`(`UserRole`)은 `user` 또는 `admin`이다. 허용 목록에 적힌 역할이고, 관리자 화면은 `admin`만 연다.
- **문장 번호(`Sentence.idx`)는 책 전체에서 0부터 이어진다.** `ChapterMeta.first_sentence_idx`~`last_sentence_idx`만 보고 어떤 문장이 어느 챕터인지 안다. 리더의 위치(`?s=M`), 마지막 읽은 위치, 나중의 위치 알림이 모두 이 번호를 쓴다.
- **버전**: BE는 언제나 최신 버전을 준다. 책 정보는 v1인데 챕터가 v2로 오면(읽는 도중 다시 적재됨) `chapterQuery`가 받은 본문을 v2 키에 넣어 두고, 책 정보를 무효화한 뒤 `BookVersionChangedError`를 던진다. 리더는 이 에러를 에러가 아니라 "불러오는 중"으로 보이고, 새 책 정보가 오면 v2 키로 옮겨 간다.
- 관리자 타입은 같은 책을 버전별로 본다: `AdminBookSummary`(현재 버전, 버전 수, 시각) → `AdminBookDetail`(버전 목록) → `AdminBookVersionDetail`(챕터별 장면 수, 임베딩 모델과 차원) → `AdminChapter`(본문 + `Scene`: 문장 범위, 캡션, valence·arousal, 태그, GEMS, 언급된 곡, 임베딩이 있는 모델).

---

## 7. 리더 (`/books/:bookId`)

### 7.1 구성

`BookReaderPage`가 책 정보(`bookDetailQuery`)를 가져오고, 다 오면 `Reader`가 `useReader(book)` 하나로 상태와 동작을 만들어 세 부분에 내려 준다.

| 부분              | 하는 일                                                                                                           |
| ----------------- | ----------------------------------------------------------------------------------------------------------------- |
| `ReaderTopBar`    | 책 목록 버튼, 가운데 제목(양쪽 칸을 같은 너비로 두는 grid), 목차 서랍(`ChapterToc`, `shared/ui/sheet`), 테마 버튼 |
| `PageStage`       | `<main>` 안의 본문 무대. 본문 띠를 재고, 잘라 보여 주고, 끌기·탭(`useSwipe`)을 받는다.                            |
| `ReaderBottomBar` | 이전·다음 쪽 버튼, 쪽 표시, 늘 있는 쪽 알림 영역(`aria-live`), 책 끝 안내                                         |

순수 계산은 `lib/`(`geometry`, `paginate`, `resolve-position`, `resolve-chapter`, `keyboard`, `swipe`)에, 상태와 React 훅은 `model/`(`use-reader`, `use-pagination`, `use-swipe`)에 둔다.

### 7.2 보여 줄 위치 정하기

`resolvePosition(book, searchParams)`. URL이 기준이고, URL에 챕터가 없을 때만 마지막 읽은 위치를 쓴다.

```mermaid
flowchart TD
    start(["📍 URL ?chapter, ?s<br/>+ book.last_position"]) --> hasCh{"?chapter 있음?"}

    hasCh -->|"없음"| lastCh{"last_position 챕터가<br/>목차에 있음?"}
    lastCh -->|"예"| chLast["그 챕터"]
    lastCh -->|"아니오"| chFirst["첫 챕터"]
    hasCh -->|"있음"| valid{"숫자이고<br/>있는 챕터?"}
    valid -->|"예"| chReq["요청한 챕터"]
    valid -->|"아니오"| chFirst

    chLast --> sCheck
    chReq --> sCheck
    chFirst --> sCheck
    sCheck{"?s가 이 챕터의<br/>문장 범위 안?"}
    sCheck -->|"예"| aS["anchor = s"]
    sCheck -->|"아니오"| lastS{"?chapter 없고<br/>last_position 문장이<br/>이 챕터 안?"}
    lastS -->|"예"| aLast["anchor = last_position.first_sentence_idx"]
    lastS -->|"아니오"| aFirst["anchor = 챕터 첫 문장"]

    aS --> done
    aLast --> done
    aFirst --> done
    done(["✅ ReaderPosition<br/>chapterNo · meta · anchor · atEnd"])

    classDef io fill:#87CEEB,stroke:#333,stroke-width:2px,color:darkblue
    classDef decision fill:#FFD700,stroke:#333,stroke-width:2px,color:black
    classDef result fill:#90EE90,stroke:#333,stroke-width:2px,color:darkgreen
    class start,done io
    class hasCh,lastCh,valid,sCheck,lastS decision
    class chLast,chFirst,chReq,aS,aLast,aFirst result
```

- `atEnd`는 기준 문장이 챕터 마지막 문장(첫 문장과 다를 때)이면 참이고, 그러면 마지막 쪽을 연다. 이전 챕터로 넘어올 때 쓴다.
- 목차가 비어 있으면 `null`이고 본문을 요청하지 않는다 (`enabled: position !== null`).

### 7.3 쪽 재기

본문은 CSS 다단(`column-width` = 쪽 너비)으로 오른쪽으로 길게 이어진 띠 하나다. 쪽을 나누는 계산은 브라우저가 이미 해 둔 배치를 **읽기만** 한다.

```mermaid
sequenceDiagram
    autonumber
    participant R as useReader
    participant Q as ⚡ chapterQuery
    participant P as usePagination
    participant T as 📜 본문 띠 (DOM)
    participant L as lib/paginate

    R->>R: pageGeometry(무대 너비·높이, 쪽 수, 본문 글자 크기)
    Note over R: 쪽 수 = 보기 설정 (두 쪽인데 쪽 너비가 320px 미만이면 한 쪽)<br/>본문 글자 크기 = 루트 글자 크기 × 글자 크기 단계<br/>쪽 너비 최대 660px, 높이는 줄 높이(본문 글자 크기 × 1.8)의 배수
    R->>Q: useQuery(chapterQuery(bookId, version_no, chapterNo))
    R->>Q: useQueries(앞뒤 2챕터) · 글꼴 조각 미리 받기
    Q-->>R: Chapter
    R->>P: usePagination(chapter, geometry, fontsVersion)
    P->>P: key = 책 · 버전 · 챕터 · 쪽 너비 · 높이 · 간격 · 글자 크기 · 글꼴
    Note over T: 쪽 표가 나오기 전에는 invisible
    T->>P: ref 콜백 measureRef(element)<br/>key가 바뀌면 새 콜백이 커밋 직후 불린다
    P->>L: measurePages(track, key, pageStride)
    L->>T: span[data-sentence-idx].getClientRects()
    L->>L: buildPageLayout: left / pageStride → 쪽 번호
    L-->>P: PageLayout (pageCount, ranges, startPage)
    P-->>R: layout (key가 같을 때만, 아니면 null)
    R->>L: pageForAnchor(layout, anchor, atEnd)
    R->>T: translateX(-보이는 화면 × 화면 폭), 움직임 없이
    R->>T: data-chapter, data-first-sentence, data-last-sentence, data-settings-commit
```

- 화면 크기, 쪽 보기, 글자 크기 단계, 글꼴 로딩, 브라우저 글자 크기가 바뀌면 `key`가 바뀌어 다시 잰다. 그 뒤 `pageForAnchor`가 **같은 기준 문장이 보이는 쪽**을 다시 찾으므로 읽던 자리가 유지된다.
- 루트 글자 크기는 `shared/lib/dom`의 `useRootFontSize`가 읽는다. 설정이 바뀌면 막대(rem)가 커져 무대 크기가 바뀌고, 다시 렌더할 때 값을 다시 읽는다 (phase 26).
- **보기 설정**(phase 30, `useViewSettings`): 상단 막대의 `Aa` 버튼 창에서 쪽 보기(한 쪽 | 두 쪽)와 글자 크기(87.5·100·112.5·125·150%)를 고른다. 이 기기의 `localStorage`(`diegesis:reader-view`)에 저장한다. 저장값이 없으면(첫 방문) 그때 창이 데스크톱 크기(가로 화면, 1024px 이상)인지로 정하고 바로 저장해서, 그 뒤로는 창 너비로 바뀌지 않는다 (2026-12-03 회의 D1·D2).
- **설정 확정 수**(`settingsCommit`, 무대의 `data-settings-commit`): 쪽 보기는 누른 순간, 글자 크기는 창이 닫힐 때(열 때와 크기가 다를 때만) 1 오른다. 위치 알림 phase가 이 값이 바뀌면 다음 화면의 곡을 다시 받는다 (D3·D4).
- 무대의 `data-*-sentence` 속성은 음악 phase에서 위치 알림(`POST /books/{id}/position`)에 쓸 자리다.

### 7.4 입력에서 쪽 넘기기까지

```mermaid
flowchart LR
    kb["⌨️ 키보드<br/>→ · PageDown · Space<br/>← · PageUp · Shift+Space"] --> guard{"입력 중 · 수정키 ·<br/>목차 열림 · 버튼 위 Space?"}
    guard -->|"예"| skip["리더가 가로채지 않음"]
    guard -->|"아니오"| can
    swipe["👆 가로 끌기 · 탭<br/>useSwipe"] --> can
    btn["🔘 하단 막대<br/>이전 쪽 · 다음 쪽"] --> can
    can{"canPrev / canNext"} -->|"가능"| turn["turn(dir)"]

    toc["📑 목차 열기 → 장 선택"] --> goto["goToChapter(n)<br/>그 장 첫 문장, 미끄러짐 없음"]

    classDef input fill:#87CEEB,stroke:#333,stroke-width:2px,color:darkblue
    classDef decision fill:#FFD700,stroke:#333,stroke-width:2px,color:black
    classDef action fill:#90EE90,stroke:#333,stroke-width:2px,color:darkgreen
    classDef muted fill:#F5F5F5,stroke:#333,stroke-width:2px,color:black
    class kb,swipe,btn,toc input
    class guard,can decision
    class turn,goto action
    class skip muted
```

- **끌기**(`useSwipe`, Pointer 이벤트): 가로로 10px 넘게(세로보다 많이) 움직이면 끌기다. 끄는 동안 글자는 움직이지 않는다. 놓을 때 보이는 너비의 20%를 넘게 끌었거나 끈 방향으로 빠르게 튕겼으면 넘긴다 (phase 29. 그전에는 띠가 손가락을 따라왔다).
- **글 선택**: 리더 전체가 `select-none`이라 끌기와 글 선택이 겹치지 않는다 (phase 29).
- **끝 쪽 버튼**은 `disabled`가 아니라 `aria-disabled`라 포커스가 남는다 (phase 20).

### 7.5 쪽 넘김 상태

`turn(dir)`은 같은 챕터 안이면 띠를 다음 화면 자리로 옮기고, 챕터 경계면 바로 이웃 챕터로 위치를 바꾼다. 어느 쪽이든 움직임 없이 바로 바뀐다 (phase 29. 그전에는 띠가 300ms 미끄러지고 챕터 경계에서는 이웃 챕터 화면까지 밀려 들어왔다).

```mermaid
stateDiagram-v2
    direction LR
    state "화면 n (챕터 c)" as View
    state "화면 n±1 (챕터 c)" as Next
    state "이웃 챕터 첫·마지막 화면" as Neighbor

    [*] --> View
    View --> Next: turn, 대상 화면이 챕터 안 (?s replace)
    View --> Neighbor: turn, 챕터 경계, 이웃 챕터 있음 (?chapter&s push)
    View --> View: turn, 책의 처음·끝 (아무것도 하지 않음)
```

| 전이                 | URL 변화                                    |
| -------------------- | ------------------------------------------- |
| 같은 챕터 안 쪽 넘김 | `?s`만 바꾸고 `replace` (방문 기록 안 쌓임) |
| 챕터 경계 넘김       | 새 `?chapter&s`를 `push` (뒤로 가기 가능)   |
| 목차에서 이동        | 새 `?chapter&s`를 `push`                    |

- 앞뒤 2챕터와 그 글꼴 조각은 늘 미리 받는다. 챕터 경계에서 바로 넘어갈 때 빈 화면이나 다른 글꼴이 보이지 않게 하려는 것이다.
- 다음 챕터로 가면 그 챕터 첫 문장, 이전 챕터로 가면 마지막 문장을 기준으로 삼아 마지막 쪽이 열린다.
- 넘긴 쪽 번호(`turned`)는 같은 쪽 표·같은 기준 문장인 동안만 쓴다. 기준 문장이 앞 쪽에서 이어지는 문장이면 그 문장으로 찾은 쪽이 넘긴 쪽보다 한 쪽 앞이기 때문이다.
- 움직임 줄이기(`prefers-reduced-motion`)와 관계없이 쪽 넘김에는 움직임이 없다. 목차 시트는 움직임 줄이기면 미끄러지지 않고 흐려진다.

---

## 8. 관리자 (`/admin`)

```mermaid
flowchart LR
    gate["AdminLayout<br/>me.role === 'admin'?"] -->|"아니오"| deny["관리자만 쓸 수 있습니다<br/>관리자 API를 부르지 않음"]
    gate -->|"예"| home["AdminPage"]
    home --> upload["BundleUploader<br/>zip 선택 → POST /admin/bundles"]
    upload --> result{"결과"}
    result -->|"성공"| ok["UploadSuccess<br/>책 ID · 버전 · 무시한 필드 ·<br/>정규화한 벡터"]
    result -->|"422 BUNDLE_INVALID"| bad["UploadFailureNotice<br/>파일별 오류 · 전체 복사"]
    result -->|"5xx · 응답 없음"| unknown["적재 결과를 확인하지 못했습니다<br/>(이미 저장됐을 수 있음)"]
    home --> list["LoadedBookList<br/>GET /admin/books"]
    list --> b["AdminBookPage<br/>버전 목록"]
    b --> v["AdminBookVersionPage<br/>챕터별 장면 수 · 임베딩 모델"]
    v --> c["AdminChapterPage<br/>본문 + 장면 · 이전·다음 챕터"]

    classDef gateC fill:#FFD700,stroke:#333,stroke-width:2px,color:black
    classDef pageC fill:#87CEEB,stroke:#333,stroke-width:2px,color:darkblue
    classDef okC fill:#90EE90,stroke:#333,stroke-width:2px,color:darkgreen
    classDef errC fill:#FFB6C1,stroke:#DC143C,stroke-width:2px,color:black
    class gate,result gateC
    class home,upload,list,b,v,c pageC
    class ok okC
    class deny,bad,unknown errC
```

- 관리자 화면은 BE 계약·검증 메시지와 같은 말(`챕터`)을 쓴다. 독자 화면은 `장`이다 (design-system 4.7).
- 화면 위치는 `PageTrail`(브레드크럼)로 보이고, 주소는 `shared/config`의 `adminRoutes`가 만든다.

---

## 9. 테마

`shared/lib/theme/ThemeProvider`가 상태를 갖고, `features/theme-toggle` 버튼이 바꾼다.

```mermaid
stateDiagram-v2
    direction LR
    state "system (OS 설정 따름)" as system
    state "light" as light
    state "dark" as dark

    [*] --> system: 저장값 없음 또는 localStorage 접근 불가
    system --> light: 버튼
    light --> dark: 버튼
    dark --> system: 버튼
```

- 고른 값은 `localStorage`(`diegesis-theme`)에 저장한다. 첫 화면은 `index.html`의 인라인 스크립트가 `dark` 클래스를 먼저 붙여 깜박임이 없다.
- 테마를 바꾸는 순간에만 전환(transition)을 꺼서 요소마다 색이 따로 바뀌지 않는다 (phase 21).
- 버튼 이름은 테마마다 완성된 문장이다 (`테마 바꾸기, 지금은 다크 모드입니다`).
- 색은 의미 토큰 클래스만 쓰므로 다크 모드는 토큰 값만 바뀌면 저절로 맞춰진다 ([design-system.md](../design-system.md)).

---

## 10. 품질 가드레일, CI, 배포

규칙과 강제 수단의 전체 표는 [guardrails.md](../guardrails.md), CI·배포의 자세한 설정은 [architecture.md](../architecture.md) 5·6장에 있다.

```mermaid
flowchart TD
    pr["🔀 main을 향한 PR<br/>또는 main 푸시"] --> ci & cb

    subgraph ci["✅ GitHub Actions job: check"]
        direction TB
        i1["📦 pnpm install --frozen-lockfile<br/>3일 안 된 버전 거부 · 설치 스크립트 끔"]
        i0["작업 절차 검사 (PR만)<br/>커밋 형식 · 문서와 코드 분리 · phase 승인 순서 ·<br/>PR 설명 링크 · 리뷰가 마지막 변경 뒤 ·<br/>RED가 구현보다 먼저 · RED가 실제로 실패"]
        i2["format:check"]
        i3["lint<br/>ESLint · steiger FSD · 가드레일 자체 검사"]
        i4["typecheck"]
        i5["build"]
        i7["test<br/>제품 코드 (Vitest)"]
        i6["test:scripts<br/>절차 검사 · Claude Code 훅 · CSP 해시"]
        i1 --> i0 --> i2 --> i3 --> i4 --> i5 --> i7 --> i6
    end

    subgraph cb["☁️ Cloud Build"]
        direction TB
        fePr["fe-pr: 목 이미지 → pr-번호 미리보기 (트래픽 없음)"]
        feMain["fe-main: 운영 이미지 → 새 리비전으로 트래픽 100%"]
    end

    ci --> rule{"🛡️ ruleset<br/>check 통과 +<br/>리뷰 대화 해결?"}
    rule -->|"예"| merge["merge commit만 허용"]
    rule -->|"아니오"| block["❌ 머지 막힘<br/>관리자도 우회 없음"]
    merge --> feMain

    classDef trigger fill:#87CEEB,stroke:#333,stroke-width:2px,color:darkblue
    classDef step fill:#90EE90,stroke:#333,stroke-width:2px,color:darkgreen
    classDef decision fill:#FFD700,stroke:#333,stroke-width:2px,color:black
    classDef error fill:#FFB6C1,stroke:#DC143C,stroke-width:2px,color:black
    class pr trigger
    class i0,i1,i2,i3,i4,i5,i6,i7,merge,fePr,feMain step
    class rule decision
    class block error
```

설계에 직접 영향을 주는 가드레일:

- `shared/api` 밖에서 `fetch` 금지 → 모든 요청이 `apiClient`를 지난다 (5장).
- 제품 레이어에서 `useEffect`·타이머 금지 → 리더의 쪽 재기를 ref 콜백으로, 외부 구독(크기, 미디어 쿼리, 글꼴, 루트 글자 크기, 키보드)을 `shared/lib/dom` 훅으로 만든 이유다 (7.3).
- 색 값·팔레트 클래스 금지 → 다크 모드가 토큰만으로 맞춰진다 (9장).
- 컴포넌트의 `outline-none`·`focus-visible:ring-*` 금지 → 포커스 표시는 전역 하나 (design-system 4.6).
- CSP는 nginx가 화면 응답에만 붙인다. `index.html` 인라인 스크립트를 고치면 해시도 바꾸고, 다르면 `test:scripts`가 실패한다.

---

## 11. 열린 질문과 다음 단계

| 항목             | 지금                                          | 다음                                                      |
| ---------------- | --------------------------------------------- | --------------------------------------------------------- |
| 읽은 위치 알림   | 무대 `data-*-sentence`에 범위만 노출          | 음악 phase에서 `POST /books/{id}/position` 묶어 보내기    |
| 음악 재생        | 없음. 관리자 화면에서 장면·임베딩 적재만 확인 | 장면 → 구간 검색 → 재생. CSP에 음원 주소 추가             |
| API 타입         | `entities`에 손으로 쓴 snake_case 타입        | BE `/api/openapi.json`으로 자동 생성 검토                 |
| 세로 스크롤 리더 | 쪽 넘김만                                     | 작은 화면에서 스크롤로 읽는 모드 (phase 19에서 미룸)      |
| SEO              | 필요 없음 (로그인한 테스트 참가자만)          | 필요해지면 React Router framework mode로 라우트 단위 전환 |
| 낭독기 실제 확인 | 속성(`role="status"`, `aria-live`)만 확인     | 실제 낭독기로 로딩·쪽 알림 확인                           |
