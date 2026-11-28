#!/usr/bin/env bash
set -euo pipefail

SITE_ROOT="/var/www/portfolio"
RELEASES_DIR="$SITE_ROOT/releases"
CURRENT_LINK="$SITE_ROOT/current"
KEEP_RELEASES=3
MAX_ARCHIVE_BYTES=$((100 * 1024 * 1024)) # 100 MiB safety ceiling

HOME_DIR="$(getent passwd "${SUDO_USER:?run this through sudo}" | cut -d: -f6)"
ARCHIVE="$HOME_DIR/release.tar.gz"

if [[ ! -f "$ARCHIVE" || -L "$ARCHIVE" ]]; then
  echo "No release archive found at $ARCHIVE" >&2
  exit 1
fi

ARCHIVE_SIZE="$(stat -c '%s' "$ARCHIVE")"
if (( ARCHIVE_SIZE == 0 || ARCHIVE_SIZE > MAX_ARCHIVE_BYTES )); then
  rm -f "$ARCHIVE"
  echo "Refusing archive of unexpected size: ${ARCHIVE_SIZE} bytes" >&2
  exit 1
fi

# Validate archive contents before extracting: allow only regular files and
# directories with clean relative paths (no traversal, symlinks, or special files).
TAR_LIST="$(tar -tzvf "$ARCHIVE")"
if [[ -z "$TAR_LIST" ]]; then
  rm -f "$ARCHIVE"
  echo "Refusing empty archive." >&2
  exit 1
fi

while read -r mode _owner _size _date _time entry; do
  type_char="${mode:0:1}"

  if [[ "$type_char" != "-" && "$type_char" != "d" ]]; then
    rm -f "$ARCHIVE"
    echo "Refusing non-regular tar entry ($type_char): $entry" >&2
    exit 1
  fi

  if [[ "$entry" == /* || "$entry" == ".." || "$entry" == ../* || "$entry" == */../* || "$entry" == */.. ]]; then
    rm -f "$ARCHIVE"
    echo "Refusing unsafe path in archive: $entry" >&2
    exit 1
  fi
done <<< "$TAR_LIST"

install -d -m 755 -o root -g root "$SITE_ROOT" "$RELEASES_DIR"

STAMP="$(date -u +%Y%m%d-%H%M%S)"
NEW_RELEASE="$(mktemp -d "$RELEASES_DIR/${STAMP}-XXXXXX")"
TMP_LINK="$SITE_ROOT/.current.tmp.$$"
DEPLOYED=0

cleanup() {
  rm -f "$ARCHIVE" "$TMP_LINK"
  if (( DEPLOYED == 0 )) && [[ -d "$NEW_RELEASE" ]]; then
    rm -rf "$NEW_RELEASE"
  fi
}
trap cleanup EXIT

tar --no-same-owner --no-same-permissions -xzf "$ARCHIVE" -C "$NEW_RELEASE"

# Sanity-check expected Astro static output before flipping the live symlink.
if [[ ! -s "$NEW_RELEASE/index.html" || ! -d "$NEW_RELEASE/_astro" ]]; then
  echo "Extracted archive is missing index.html or _astro/; aborting." >&2
  exit 1
fi

chown -R root:root "$NEW_RELEASE"
find "$NEW_RELEASE" -type d -exec chmod 755 {} +
find "$NEW_RELEASE" -type f -exec chmod 644 {} +

# Atomic symlink swap: Nginx reads the new release immediately with zero downtime.
ln -sfn "$NEW_RELEASE" "$TMP_LINK"
mv -Tf "$TMP_LINK" "$CURRENT_LINK"
DEPLOYED=1

# Prune older releases, keeping the newest KEEP_RELEASES for instant rollback.
mapfile -t OLD_RELEASES < <(
  find "$RELEASES_DIR" -mindepth 1 -maxdepth 1 -type d -printf '%T@ %p\n' \
    | sort -rn \
    | tail -n +"$((KEEP_RELEASES + 1))" \
    | cut -d' ' -f2-
)

for dir in "${OLD_RELEASES[@]}"; do
  if [[ "$dir" != "$NEW_RELEASE" ]]; then
    rm -rf "$dir"
  fi
done

echo "Deployed static release: $(basename "$NEW_RELEASE")"
