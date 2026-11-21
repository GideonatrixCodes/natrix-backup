#!/usr/bin/env bash
# Restore the Natrix OS backup onto this machine (git-bash / MSYS version).
# Secrets (.env, auth.json) are NOT restored by design — see SECRETS.md.
# Safe to re-run: overwrites restored files, never deletes anything not in the backup.
set -u

REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
HERMES="${LOCALAPPDATA:-$HOME/AppData/Local}/hermes"
VAULT="D:/mysecondbrain_gideonatrix/mysecondbrain"
DASH="$HOME/jarvis-network"
LIVE="$REPO/live"

if [ ! -d "$LIVE/hermes" ]; then
  echo "No backup found at $LIVE" >&2
  echo "Clone it first: git clone https://github.com/GideonatrixCodes/natrix-backup.git" >&2
  exit 1
fi

copy_tree() {
  local src="$1" dst="$2"
  if [ ! -d "$src" ]; then echo "  skip (not in backup): $src"; return 0; fi
  mkdir -p "$dst"
  cp -a "$src/." "$dst/" && echo "  restored: $dst"
}

set_junction() {
  local link="$1" target="$2"
  if [ ! -d "$target" ]; then echo "  skip junction (target missing): $link"; return 0; fi
  if [ -L "$link" ] || [ -d "$link" ]; then
    rm -rf "$link"
  fi
  # mklink /J needs a native path and cmd
  cmd //c mklink //J "$(cygpath -w "$link")" "$(cygpath -w "$target")" >/dev/null \
    && echo "  junction: $link -> $target" \
    || echo "  FAILED junction: $link"
}

echo "Restoring from: $REPO"
copy_tree "$LIVE/hermes"    "$HERMES"
copy_tree "$LIVE/profiles"  "$HERMES/profiles"
copy_tree "$LIVE/vault"     "$VAULT"
copy_tree "$LIVE/dashboard" "$DASH"

echo "Rebuilding junctions..."
set_junction "$HERMES/skills"          "$VAULT/skills"
set_junction "$HERMES/desktop-plugins" "$VAULT/desktop-plugins"
set_junction "$VAULT/plugins"          "$HERMES/plugins"

cat <<NEXT

Restore complete.
Next steps:
  1. Re-enter your keys  ->  see SECRETS.md  (->  $HERMES/.env)
  2. Sign back in        ->  hermes auth login ; hermes model
  3. Start auto-sync     ->  python tools/natrix_backup_sync.py
  4. Verify              ->  hermes doctor ; hermes config get model.default
NEXT
