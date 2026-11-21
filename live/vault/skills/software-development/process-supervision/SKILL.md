---
name: process-supervision
description: Use when writing a watchdog/supervisor for a local service.
version: 1.0.0
author: ed
license: MIT
metadata:
  hermes:
    tags: [watchdog, supervisor, process, windows, ops]
---
# Supervising a local service (watchdog patterns that survived real failures)

Generic lessons extracted from shipping `clips-company/watchdog_clipskitty.py` and
`jarvis-network/watchdog.py`.

## When to Use

- Writing or reviewing any "keep X alive" watchdog/supervisor loop.
- A supervised service dies and nothing brings it back, or a restart "succeeds"
  but the service is clearly on the wrong data/config.
- Debugging a supervisor whose own log lines go missing, or duplicate instances
  of a service that were assumed to be impossible.

## Log BEFORE you spawn
A supervisor that passes its own log file handle as the child's stdout will
**lose the line it writes after `Popen`** — the child inherits the handle and its
first flush overwrites anything written between spawn and flush. Reproduced twice:
a `start: engine launching ...` line vanished on every single start, and a retry
loop did NOT fix it (it re-lost it every time).

Write the decision line first, then spawn. Expected order:
`watchdog up` -> `start: launching (why)` -> child output.

Applies to ANY supervisor that shares a log file with its child, not just Python.

## Lock a dedicated port, not the serving port
Hold a loopback socket for the supervisor's lifetime and **exit if it is taken**.
On Windows `SO_REUSEADDR` lets two instances bind the same serving port, so
"port already in use" is NOT a duplicate guard. Duplicate instances are then
invisible until you count processes — check with
`Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*<script>*' }`,
never `ps -ef` (grep reports "Binary file matches" and hides rows here).

## Verify by CONTENT, not by health status
A health check proves the process is up, not that it is doing the right thing.
Real failure this catches: an engine that resolves its data dir differently per
launch mode boots **green and healthy against an empty database** — `/health` 200,
every route answering, 0 rows. Always corroborate a restart with a content read
(e.g. `select count(*) from videos` -> the known number) plus the ordered log lines.

## Pin every path the child resolves implicitly
Env vars, config files and working directories are all launch-dependent. Pin the
data dir explicitly (env var wins over a relative config value), and **refuse to
start** when the expected state file is missing — a supervisor that happily boots
an empty store is worse than one that stays down.

Copy the config rather than pointing at a default: a repo default can name a
different model/backend than the one the box actually runs, so the "obvious"
config silently changes behaviour.

## Back off on a young death
If a start dies inside ~90 s, wait minutes before retrying. Services that resume
interrupted work on start can die on the same path every time, so a plain
health-poll loop hot-spins and can mark real work failed on each pass. Track
`last_start` and stretch the interval when the previous life was short.

## Publish the supervisor's STATE, not just its log
A health check answers "is the process up". A dashboard needs "is it starting,
down, or backing off" — a flat "unreachable" during a restart window reads as a
total outage and gets reported as one. Have the supervisor write a small JSON
status on every state change and expose it same-origin for the UI:
`{ts, engine_up, starting, last_start, starts, backoff_remaining_s, data_dir}`.

- Write it ATOMICALLY (`<name>.tmp` then `replace()`) so a reader never sees a
  half-written file.
- `starting` is the field that matters: set it immediately after a spawn and
  clear it on the first healthy poll. The gap between "spawned" and "healthy"
  is then labelled rather than misread as "down". Expect it to read
  `engine_up:false, starting:true` right after a restart — that is the honest
  state, not a bug.
- Include `ts`: the file only refreshes on the poll cadence, so the consumer
  can show staleness instead of presenting a stale reading as current.

## Handoff to the child
- `--config` style top-level flags usually go BEFORE the subcommand; argparse
  rejects them after it. Check `--help` output order before scripting a launch.
- Kill the whole tree: the wrapper/shell PID is not the service PID. Find the
  listener's PID (`netstat -ano | grep LISTENING | grep :<port>`) and kill that.
- `MSYS_NO_PATHCONV=1 taskkill /F /T /PID <pid>` — single slashes; `//F` is
  passed through verbatim and rejected as an invalid option, and git-bash
  path-mangles a bare `/PID` without `MSYS_NO_PATHCONV=1`.
- The PID a background-task harness reports for a launched daemon is a WRAPPER,
  not the daemon. Killing it leaves the service running and you conclude the
  kill "didn't take". Look the process up by command line instead
  (`Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like
  '*<script>*' }`), and for a SUPERVISOR match on its lock port rather than a
  serving port — it may not serve anything.
- After any restart, re-read state from the service's own store, not from the
  supervisor's log.
