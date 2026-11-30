#!/usr/bin/env sh
# Installs the skills into Codex CLI by linking each skill folder into the Codex
# skills directory ($CODEX_HOME/skills, default ~/.codex/skills).
#
#   ./scripts/install-codex.sh            # symlink (updates follow `git pull`)
#   ./scripts/install-codex.sh --copy     # copy instead of symlink
set -eu

ROOT=$(cd "$(dirname "$0")/.." && pwd)
TARGET="${CODEX_HOME:-$HOME/.codex}/skills"
MODE="link"
[ "${1:-}" = "--copy" ] && MODE="copy"

mkdir -p "$TARGET"
for dir in "$ROOT"/skills/*/; do
  name=$(basename "$dir")
  dest="$TARGET/$name"
  if [ -e "$dest" ] || [ -L "$dest" ]; then
    echo "skip $name: $dest already exists (remove it to reinstall)"
    continue
  fi
  if [ "$MODE" = "copy" ]; then
    cp -R "$dir" "$dest"
  else
    ln -s "${dir%/}" "$dest"
  fi
  echo "installed $name -> $dest"
done
echo "Restart Codex to load the skills."
