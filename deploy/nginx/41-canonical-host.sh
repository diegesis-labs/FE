#!/bin/sh
# 다른 주소로 들어온 요청을 운영 주소로 보낼지 정한다 (Phase 31). nginx 공식 이미지가 시작할 때 /docker-entrypoint.d/ 의 스크립트로 실행한다.
# Cloud Run은 서비스 하나에 기본 주소를 둘 붙이고, 하나만 끌 수 없다. BE의 FRONTEND_URL(로그인 돌아올 주소, Origin 확인,
# 음원 버킷 CORS)은 그중 하나만 알므로, 다른 주소로 들어온 사용자를 같은 경로·쿼리 그대로 운영 주소로 보낸다.
# - CANONICAL_ORIGIN: 운영 주소. 예: https://diegesis-fe-fcfmer236q-du.a.run.app (BE FRONTEND_URL과 같은 값)
# - ALIAS_HOSTS: 운영 주소로 보낼 호스트 이름. 공백으로 여럿. 예: diegesis-fe-872555598631.asia-northeast3.run.app
# 둘 다 비어 있으면 아무것도 보내지 않는다 (로컬, 데모 모드). 값이 잘못되면 컨테이너가 뜨지 않게 실패한다.
# 조용히 잘못 보내거나 무한 리디렉션되는 것보다 배포 실패가 낫다.
set -eu
# ALIAS_HOSTS를 공백으로 나눌 때 *, ? 같은 글자가 파일 이름으로 펼쳐지지 않게 한다.
set -f

out=/etc/nginx/canonical-hosts.conf
me=$(basename "$0")

canonical="${CANONICAL_ORIGIN:-}"
# 공백만 있는 값은 빈 값으로 본다. 앞뒤와 사이의 공백을 한 칸으로 줄인다.
set -- ${ALIAS_HOSTS:-}
aliases="$*"

if [ -z "$canonical" ] && [ -z "$aliases" ]; then
  : > "$out"
  echo "$me: CANONICAL_ORIGIN, ALIAS_HOSTS 없음. 다른 주소로 보내지 않는다."
  exit 0
fi

if [ -z "$canonical" ] || [ -z "$aliases" ]; then
  echo "$me: CANONICAL_ORIGIN과 ALIAS_HOSTS는 함께 쓴다 (하나만 있음)." >&2
  exit 1
fi

canonical="${canonical%/}"
case "$canonical" in
  https://* | http://*) ;;
  *)
    echo "$me: CANONICAL_ORIGIN은 https://호스트 형태여야 한다: $canonical" >&2
    exit 1
    ;;
esac
canonical_host="${canonical#*://}"
case "$canonical_host" in
  "" | */* | *[!A-Za-z0-9.:-]*)
    echo "$me: CANONICAL_ORIGIN에는 경로 없이 출처(호스트와 포트)만 쓴다: $canonical" >&2
    exit 1
    ;;
esac
canonical_host=$(printf '%s' "${canonical_host%%:*}" | tr 'A-Z' 'a-z')

: > "$out"
for alias in $aliases; do
  case "$alias" in
    *[!A-Za-z0-9.-]*)
      echo "$me: ALIAS_HOSTS에는 포트, 경로 없이 호스트 이름만 쓴다: $alias" >&2
      exit 1
      ;;
  esac
  if [ "$(printf '%s' "$alias" | tr 'A-Z' 'a-z')" = "$canonical_host" ]; then
    echo "$me: 운영 주소의 호스트가 ALIAS_HOSTS에도 있다 (자기 자신으로 보내게 된다): $alias" >&2
    exit 1
  fi
  # 템플릿의 map 블록이 이 파일을 include 한다. map의 문자열 비교는 대소문자를 가리지 않는다.
  printf '"%s" "%s";\n' "$alias" "$canonical" >> "$out"
  echo "$me: $alias 로 온 요청을 $canonical 로 보낸다."
done
