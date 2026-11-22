#!/usr/bin/env bash
# Verify the Natrix OS GitHub backup is alive and in sync.
# Usage: bash scripts/verify_backup.sh
set -u
REPO="C:/Users/GideoNatrix/natrix-backup"
PORT=8772

cd "$REPO" || { echo "FAIL: repo not found at $REPO"; exit 1; }

local_sha=$(git rev-parse HEAD 2>/dev/null)
remote_sha=$(git ls-remote origin HEAD 2>/dev/null | cut -f1)

echo "local  HEAD : ${local_sha:-<none>}"
echo "remote HEAD : ${remote_sha:-<unreachable>}"
if [ -n "$local_sha" ] && [ "$local_sha" = "$remote_sha" ]; then
  echo "sync       : IN SYNC"
else
  echo "sync       : OUT OF SYNC (or push still in flight)"
fi

if netstat -ano | grep ":$PORT " | grep -q LISTENING; then
  echo "watchdog   : LISTENING on $PORT"
else
  echo "watchdog   : NOT LISTENING on $PORT"
fi

echo "--- last log lines ---"
tail -5 backup_sync.log 2>/dev/null || echo "(no backup_sync.log)"
