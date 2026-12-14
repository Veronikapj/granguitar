#!/usr/bin/env bash
# 배포용 public/ 폴더를 새로 만든다.
# 저장소 전체가 아니라 아래 허용 목록에 있는 웹 파일만 복사한다
# (.git, tools, 보안 규칙, 설정 파일 등은 절대 올라가지 않는다).
# firebase.json의 hosting.predeploy에서 배포 직전에 자동으로 실행된다.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/public"

# 사이트에 올릴 파일과 폴더 (여기에 없는 것은 배포되지 않는다)
FILES=(index.html index.css)
DIRS=(js data images media)
# 폴더 안에서도 이 확장자만 복사한다
EXTS=(html css js json jpg jpeg png gif bmp webp svg ico mp4 mp3)

rm -rf "$OUT"
mkdir -p "$OUT"

for f in "${FILES[@]}"; do
    cp "$ROOT/$f" "$OUT/$f"
done

includes=(--include='*/')
for e in "${EXTS[@]}"; do
    includes+=(--include="*.$e" --include="*.$(echo "$e" | tr '[:lower:]' '[:upper:]')")
done
for d in "${DIRS[@]}"; do
    # 숨김 파일·폴더는 먼저 빼고, 허용한 확장자만 담는다
    rsync -a --exclude='.*' "${includes[@]}" --exclude='*' --prune-empty-dirs "$ROOT/$d" "$OUT/"
done

# 마지막 안전 확인: 숨김 파일이나 허용 목록 밖의 최상위 항목이 있으면 배포를 멈춘다
if find "$OUT" -name '.*' | grep -q .; then
    echo "build_public: 숨김 파일이 public/에 들어갔습니다. 배포를 중단합니다." >&2
    find "$OUT" -name '.*' >&2
    exit 1
fi
allowed=" ${FILES[*]} ${DIRS[*]} "
for entry in "$OUT"/*; do
    name="$(basename "$entry")"
    if [[ "$allowed" != *" $name "* ]]; then
        echo "build_public: 허용 목록에 없는 항목($name)이 있습니다. 배포를 중단합니다." >&2
        exit 1
    fi
done

echo "build_public: $(find "$OUT" -type f | wc -l | tr -d ' ')개 파일, $(du -sh "$OUT" | cut -f1) → public/"
