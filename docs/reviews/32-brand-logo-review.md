# Review 32: 공식 로고 넣기

- 대상 phase: [32-brand-logo.md](../phases/32-brand-logo.md)
- 리뷰 대상: 브랜치 `feat/74-brand-logo`, 기준 커밋 `4d37200` (구현 `f631998`, `c96bb35` → `27bf408`, `92f167f`, 문서 `f68cf0f`·`4d37200`)
- 리뷰 계획 커밋: `dcd5ca6`
- 작성일: 2026-12-09
- 결과: 통과 (확인 못 한 것 두 가지, 디자이너 답 대기 두 가지는 3절·2절)

## 1. 리뷰 계획

### 1.1 변경 요약

`git diff fdbbfb9..4d37200` (23개 파일)

- `docs/design/logo/`: 디자이너가 준 원본 PNG 네 개를 그대로 넣었다.
- `public/`: 원본에서 만든 웹용 파일 아홉 개를 더하고 `favicon.svg`(Vite 아이콘)를 지웠다.
  - `favicon.ico`, `favicon-christmas.ico` (16·32·48px)
  - `apple-touch-icon.png` (180), `icon-192.png`, `icon-512.png`, `icon-maskable-512.png` (512 바탕에 아이콘 436px)
  - `wordmark-light.webp`, `wordmark-dark.webp` (투명 여백을 잘라 505×192)
- `index.html`: `favicon.svg` 링크를 `favicon.ico`로 바꾸고 `apple-touch-icon`을 더했다. 계획에 없던 `sizes` 속성은 넣지 않았다.
- `src/shared/lib/season-icon/`: `isChristmasSeason`, `applySeasonalFavicon`과 테스트 6개. `src/main.tsx`에서 `enableMocking` 전에 한 번 부른다.
- `widgets/header`, `pages/login`: 글자 "Diegesis"를 워드마크 `<img>` 두 장(`dark:hidden` / `hidden dark:block`)으로 바꿨다. 두 장 모두 `alt="Diegesis"` (계획 변경 `6ded754`).
- `docs/design-system.md`: 6장 로고 설명, 8장 파비콘 항목, 결정 기록.
- `deploy/nginx/templates/diegesis.conf.template`: 주석의 `favicon.svg`만 `favicon.ico 등`으로 고쳤다. 설정은 그대로다.

웹용 파일은 아래 스크립트로 만들었다 (Pillow, 로컬에서 한 번 실행, 패키지에 넣지 않음). 원본이 바뀌면 `python3 -I make_logo_assets.py <FE 경로>`로 다시 만든다.

```python
"""docs/design/logo/의 원본 PNG로 public/의 웹용 로고 파일을 만든다 (Phase 32).
원본을 줄이고 자르기만 한다. 다시 그리거나 색을 바꾸지 않는다."""
import sys
from pathlib import Path
from PIL import Image

root = Path(sys.argv[1])
src, out = root / 'docs/design/logo', root / 'public'
PINE = (1, 46, 41, 255)  # pine-950

def opaque_square(path, box=None):
    im = Image.open(path).convert('RGBA')
    if box:
        im = im.crop(box)
    bg = Image.new('RGBA', im.size, PINE)
    return Image.alpha_composite(bg, im)

base = opaque_square(src / 'diegesis-app-icon.png', (0, 1, 862, 863))  # 862×866, 위아래 투명 줄 제외
xmas = opaque_square(src / 'diegesis-app-icon-christmas.png')

def resized(im, s):
    return im.resize((s, s), Image.LANCZOS)

ico_sizes = [(16, 16), (32, 32), (48, 48)]
resized(base, 256).convert('RGB').save(out / 'favicon.ico', sizes=ico_sizes)
resized(xmas, 256).convert('RGB').save(out / 'favicon-christmas.ico', sizes=ico_sizes)
resized(base, 180).convert('RGB').save(out / 'apple-touch-icon.png', optimize=True)
resized(base, 192).convert('RGB').save(out / 'icon-192.png', optimize=True)
resized(base, 512).convert('RGB').save(out / 'icon-512.png', optimize=True)

# maskable: 둥글게 잘려도 D가 안전 영역(가운데 지름 80% 원) 안에 남게, 아이콘을 85%로 줄여 pine 바탕 가운데에 둔다.
mask = Image.new('RGBA', (512, 512), PINE)
inner = resized(base, 436)
mask.alpha_composite(inner, ((512 - 436) // 2, (512 - 436) // 2))
mask.convert('RGB').save(out / 'icon-maskable-512.png', optimize=True)

# 워드마크: 투명 여백을 잘라 내고 높이 192px(로그인 64px의 3배)로.
for name in ('light', 'dark'):
    im = Image.open(src / f'diegesis-wordmark-{name}.png').convert('RGBA')
    im = im.crop(im.getchannel('A').point(lambda a: 255 if a > 20 else 0).getbbox())
    w = round(im.width * 192 / im.height)
    im.resize((w, 192), Image.LANCZOS).save(out / f'wordmark-{name}.webp', quality=90, method=6)
```

### 1.2 완료 기준 확인 방법

| #   | 완료 기준                                                                                | 확인 방법                                                                                                                      | 결과                                                                                                                                                                                                                              |
| --- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm test` 통과                            | 명령 실행 (`format:check`, `test:scripts`, `check:process` 포함)                                                               | 통과. `format:check`, `lint`, `typecheck`, `build`, `test`(150), `test:scripts`(216), `check:process`(검사 4·7·8 포함) 통과. 빌드의 청크 크기 경고는 전부터 있던 것                                                               |
| 2   | `public/`에 `favicon.svg`가 없고 `index.html`이 그 파일을 가리키지 않는다                | `ls public`, `grep -rn favicon.svg` (src, index.html, deploy, dist)                                                            | 통과. `public/`에 `favicon.svg` 없음. src, index.html, deploy, dist 어디에도 `favicon.svg` 문자열 없음                                                                                                                            |
| 3   | 탭에 기본 D 아이콘, 12/1~12/25이면 크리스마스 아이콘                                     | 확장 프로그램이 없는 브라우저(Safari)로 `pnpm preview`를 열어 탭 아이콘 확인. 오늘(12/9)이므로 크리스마스 아이콘이 보여야 한다 | 확인 못 함 (사용자 확인 대기). Chrome은 확장 프로그램이 `link[rel=icon]`의 `href`를 data URL로 덮어써서 볼 수 없다. Safari로 열어 두었다. 날짜 판정과 `href` 교체는 단위 테스트 6개로, 두 `.ico` 파일(16·32·48px)은 `file`로 확인 |
| 4   | iOS Safari "홈 화면에 추가"에서 기본 D 아이콘                                            | 기기가 있으면 확인, 없으면 "확인 못 함". `apple-touch-icon.png` 응답(200, `image/png`, 180×180)은 따로 확인                    | 확인 못 함 (기기 없음). `apple-touch-icon.png`는 180×180 PNG, 개발 서버에서 200 `image/png`                                                                                                                                       |
| 5   | 라이트는 검정, 다크는 크림 워드마크. 테마를 바꾸면 새로고침 없이 바뀐다                  | 헤더와 로그인 화면을 라이트·다크로 열고, 헤더의 테마 버튼으로 바꿔 본다                                                        | 통과. 헤더: 라이트 `wordmark-light`(74×28), 테마 버튼으로 다크로 바꾸면 새로고침 없이 `wordmark-dark`로 바뀜. 로그인: 라이트·다크 각각 맞는 한 장(168×64). 다크의 책갈피·잭은 발견 사항 1                                         |
| 6   | 헤더 링크와 로그인 `h1`의 접근 가능한 이름이 "Diegesis" 하나                             | 라이트·다크 각각 접근성 트리(`read_page`)에서 링크·`h1` 이름 확인                                                              | 통과. 접근성 트리의 이름 계산(`dom-accessibility-api`, 브라우저의 실제 CSS 기준)으로 헤더 링크와 `h1` 모두 라이트·다크에서 "Diegesis" 하나. 도구의 트리 덤프(`read_page`)는 숨긴 요소까지 보여 줘서 이미지가 두 개로 나온다       |
| 7   | 첫 화면에서 워드마크 자리 때문에 레이아웃이 밀리지 않는다                                | `<img>`의 `width`·`height` 속성 확인, 네트워크를 느리게 해 첫 화면에서 헤더 높이가 그대로인지 본다                             | 통과. 두 `<img>` 모두 `width`·`height`가 있다. 이미지 요청이 실패해도 로그인 `h1`은 168×64 그대로, 헤더는 높이 `h-14` 고정이라 아래 내용이 밀리지 않는다. 느린 네트워크 시뮬레이션은 하지 않았다                                  |
| 8   | 디자인 시스템 6장이 공식 로고, 파일 위치, 크리스마스 색이 토큰이 아니라는 점을 적고 있다 | `docs/design-system.md` 6장 읽기                                                                                               | 통과. 6장에 공식 로고, 원본 위치 `docs/design/logo/`, 크리스마스 색이 토큰이 아니라는 점, 다시 만드는 방법(이 문서)이 있다                                                                                                        |

### 1.3 공통 확인 항목

| 영역   | 확인할 것                                                           | 확인 방법                                                                         | 결과                                                                                                                    |
| ------ | ------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| FSD    | 아래 레이어가 위 레이어를 import 하지 않는다                        | `season-icon`의 import 확인, `pnpm lint`(steiger)                                 | 통과. `season-icon`은 import가 없다. `pnpm lint`(steiger) 통과                                                          |
| FSD    | 같은 레이어 슬라이스끼리 import 하지 않는다                         | 헤더·로그인 diff의 import 확인                                                    | 통과. 헤더·로그인 diff에 새 import 없음                                                                                 |
| FSD    | 슬라이스 밖에서는 `index.ts`로만 import 한다                        | `main.tsx`가 `@/shared/lib/season-icon`으로 import 하는지                         | 통과. `main.tsx`는 `@/shared/lib/season-icon`으로 import                                                                |
| 디자인 | 색은 의미 토큰만 쓴다 (`#hex`, 팔레트 직접 사용 없음)               | `git diff fdbbfb9..4d37200 -- src index.html`에서 `#[0-9a-f]`, 팔레트 클래스 검색 | 통과. diff에 `#hex`, 팔레트 클래스 없음 (`h-7`, `h-16`, `dark:hidden` 등만)                                             |
| 디자인 | `index.css` 토큰을 바꾸지 않았다 (크리스마스 색은 이미지 안에만)    | `git diff --stat`에 `src/app/styles` 없음                                         | 통과. `src/app/styles` 변경 없음                                                                                        |
| 디자인 | 라이트/다크 둘 다 깨지지 않는다                                     | 완료 기준 5와 같이 화면 확인                                                      | 통과. 완료 기준 5. 다크 워드마크의 책갈피·잭은 발견 사항 1                                                              |
| 접근성 | 워드마크 대비: 라이트 검정/크림, 다크 크림/`pine-950`               | 바탕과 글자 색으로 대비 계산                                                      | 통과 (글자). 라이트 검정/`cream-50` 20.7:1, 다크 크림/`pine-950` 13.8:1. 다크의 책갈피·잭은 1.0:1 (발견 사항 1)         |
| 접근성 | 헤더 링크에 키보드로 가서 포커스 표시가 보인다                      | Tab으로 이동해 화면 확인                                                          | 통과. 헤더 링크에 포커스하면 `:focus-visible` 외곽선(2px)이 워드마크 둘레에 보인다                                      |
| 접근성 | 로그인 화면으로 옮길 때 `h1`에 포커스하는 동작(Phase 20)이 그대로다 | `h1`의 `tabIndex`·ref를 건드리지 않았는지 diff, 화면 이동 후 포커스 확인          | 통과. `h1`의 `tabIndex=-1`과 ref는 그대로. 로그아웃으로 `/login`에 오면 포커스가 `h1`에 간다                            |
| 상태   | 이미지를 못 불러오면 `alt` 글자가 보이고 이름이 남는다              | 워드마크 요청을 막고 화면 확인                                                    | 통과. 이미지 주소를 깨면 깨진 이미지 표시와 `Diegesis` 글자가 보이고, `h1` 이름도 "Diegesis"                            |
| 보안   | 새 의존성이 없다                                                    | `package.json`, `pnpm-lock.yaml` diff                                             | 통과. `package.json`, `pnpm-lock.yaml` 변경 없음                                                                        |
| 보안   | 비밀값, 토큰이 코드나 커밋에 없다                                   | diff 검색                                                                         | 통과. diff에 비밀값 없음                                                                                                |
| 보안   | CSP를 바꾸지 않아도 아이콘·워드마크가 뜬다 (`img-src`)              | 보안 헤더 스니펫의 `img-src`, 운영 이미지로 띄운 컨테이너에서 콘솔 확인           | 통과 (정적 확인). CSP는 `img-src 'self' data:`이고 새 파일은 모두 같은 출처 `/`. 운영 이미지 컨테이너로는 띄우지 않았다 |
| TDD    | RED 커밋의 테스트가 phase의 테스트 계획을 확인한다                  | `c96bb35` diff를 테스트 계획 표와 맞춰 보기                                       | 통과. `c96bb35`은 테스트 파일 하나만 담고, 테스트 계획 표의 네 동작과 apple-touch-icon을 건드리지 않는지를 확인한다     |
| TDD    | RED 커밋의 실패 이유가 바라던 것이다                                | `c96bb35`에서 `pnpm test` (모듈 없음으로 실패해야 함)                             | 통과. CI 검사 8과 같은 `check:process` 검사 8 통과. 그 시점에는 `season-icon.ts`가 없어 import에서 실패한다             |
| TDD    | 경계 사례: 12/1 0시, 12/25 끝, 11/30 끝, 12/26 0시, 링크 없음       | 테스트 파일 읽기                                                                  | 통과. 12/1 0:00, 12/25 23:59:59, 11/30 23:59:59, 12/26 0:00, 12/31, 다음 해 1/1, 7월, 아이콘 링크 없음                  |

### 1.4 이번 변경에서 특히 볼 것

- **웹용 파일이 원본과 같은 그림인지**: 다시 그리거나 색을 바꾸지 않았는지. 아이콘 가장자리의 투명 줄을 `pine-950`으로 채운 것 말고는 원본과 같아야 한다. 각 파일의 크기·형식(`file`, Pillow로 열기)과 눈으로 비교한다.
- **maskable 아이콘의 안전 영역**: 지름 80% 원 안에 D와 책갈피가 다 들어오는지 원을 그려 본다.
- **크리스마스 `.ico`의 16px**: 체크무늬 위에서도 D가 읽히는지 크게 키워 본다.
- **브라우저의 파비콘 캐시**: 12/26 이후에도 크리스마스 아이콘이 남지 않는지. 파일 이름이 다르고(`favicon-christmas.ico`) `href`만 바꾸므로 문제가 없어야 한다. nginx는 `location /`에서 `no-cache`로 보낸다.
- **숨긴 워드마크도 내려받는다**: `display: none`인 `<img>`도 브라우저가 받는다. 두 장 합쳐 약 41KB라 그대로 둘지 판단한다.
- **원본 PNG가 레포 크기를 늘린다**: 네 개 합쳐 약 790KB. `docs/` 아래라 빌드 결과에는 들어가지 않는지 `dist/` 확인.
- **다크 워드마크의 책갈피·잭**: 다크 바탕에 묻히는 문제(phase "위험과 열린 질문")가 화면에서 어느 정도인지 기록하고, 디자이너 답을 기다리는 항목으로 남긴다.
- **목 모드와 순서**: `applySeasonalFavicon`이 `enableMocking`보다 먼저 불려 MSW 준비와 상관없이 바뀌는지.

## 2. 발견 사항

| #   | 심각도 | 위치                                                              | 내용                                                                                                                                          | 조치                                                                                                          |
| --- | ------ | ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| 1   | 중간   | `public/wordmark-dark.webp` (원본 `diegesis-wordmark-dark.png`)   | 다크 바탕에서 D의 책갈피와 잭 머리가 `pine-950`이라 바탕과 같은 색(1.0:1)이 되어 사라지고, 잭의 나무색 끝만 떠 보인다. 글자(크림)는 잘 읽힌다 | 그대로 둠. 로고를 다시 칠하지 않기로 했으므로(phase "하지 않는 것") 디자이너에게 다크용 색을 받아 다시 만든다 |
| 2   | 낮음   | `public/wordmark-light.webp` (원본 `diegesis-wordmark-light.png`) | 글자가 순검정(`#000000`). 디자인 시스템은 글자에 순검정을 쓰지 않는다(1장)                                                                    | 그대로 둠. 로고를 예외로 둘지 디자이너에게 묻는다                                                             |
| 3   | 낮음   | `Header.tsx`, `LoginPage.tsx`                                     | 숨긴 쪽 워드마크(`display: none`)도 브라우저가 내려받는다. 18–24KB 한 장이 더 든다                                                            | 그대로 둠. `<picture>`와 `prefers-color-scheme`로는 사용자가 고른 테마(`.dark`)를 따를 수 없고, 양이 작다     |

- 1.4의 나머지 항목:
  - 웹용 파일을 위 스크립트로 다시 만들면 커밋된 여덟 파일과 바이트까지 같다. `icon-512.png`는 원본을 같은 방법으로 줄인 것과 픽셀 차이 0이다.
  - maskable 아이콘에서 바탕(`pine-950`)이 아닌 픽셀은 가운데에서 최대 161.6px로, 안전 영역 반지름 204.8px(80% 원) 안이다.
  - 크리스마스 `.ico`의 16px에서도 D가 읽힌다 (phase 작성 때 미리보기).
  - 크리스마스 아이콘은 파일 이름이 달라 기간이 끝난 뒤 남을 캐시가 없다. 두 `.ico`는 nginx `location /`에서 `no-cache`로 나간다.
  - 원본 PNG는 `docs/` 아래라 `dist/`에 들어가지 않는다 (`dist/` 740KB, 원본 없음).
  - `applySeasonalFavicon`은 `enableMocking`보다 먼저, 렌더 전에 불린다.

## 3. 확인 못 한 것

- **브라우저 탭 아이콘(완료 기준 3)**: 리뷰에 쓴 Chrome은 확장 프로그램이 탭 아이콘을 덮어써서 볼 수 없었다. 사용자가 Safari나 확장 프로그램 없는 브라우저에서 12/9에 크리스마스 아이콘이 보이는지 확인하면 이 칸을 고친다.
- **iOS 홈 화면 아이콘(완료 기준 4)**: 기기가 없다. 배포 뒤 iPhone에서 확인한다. Phase 33(PWA)의 기기 확인과 같이 해도 된다.
- 운영 이미지(nginx) 컨테이너에서의 CSP: 정적으로만 확인했다.

## 4. 결론

통과. 코드 수정은 없다. 탭 아이콘과 iOS 홈 화면 아이콘은 눈으로 확인하지 못했고, 다크 워드마크의 책갈피·잭 색과 라이트 워드마크의 순검정은 디자이너 답을 기다린다. 새 파일이 오면 1.1의 스크립트로 다시 만들고 이 문서에 후속 절을 더한다.
