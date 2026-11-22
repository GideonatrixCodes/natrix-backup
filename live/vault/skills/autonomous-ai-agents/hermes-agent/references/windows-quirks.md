# Windows-Specific Quirks

Hermes runs natively on Windows (PowerShell, cmd, Windows Terminal, git-bash
mintty, VS Code integrated terminal). Most of it just works, but a handful
of differences between Win32 and POSIX have bitten us — document new ones
here as you hit them so the next person (or the next session) doesn't
rediscover them from scratch.

### Input / Keybindings

**Alt+Enter doesn't insert a newline** — Windows Terminal (and mintty) grab it
for fullscreen before prompt_toolkit sees it. Use **Ctrl+Enter** instead (the
CLI binds it to newline on Windows; raw Ctrl+J does the same, harmlessly).
To inspect how your terminal reports a keystroke, run
`python scripts/keystroke_diagnostic.py` from the repo root.

### Config / Files

**HTTP 400 "No models provided" on first run** — `config.yaml` was saved with
a UTF-8 BOM (Notepad does this). Re-save as UTF-8 without BOM;
`hermes config edit` writes correctly.

### `execute_code` / Sandbox

**WinError 10106** from the sandbox child process — it can't create an
`AF_INET` socket. Root cause is usually Hermes's env scrubber dropping
`SYSTEMROOT`/`WINDIR`/`COMSPEC` (Python's `socket` needs `SYSTEMROOT` to find
`mswsock.dll`), not a broken Winsock LSP. The `_WINDOWS_ESSENTIAL_ENV_VARS`
allowlist in `tools/code_execution_env.py` covers it; if you still hit it,
echo `os.environ` inside an `execute_code` block to confirm `SYSTEMROOT` is set.

### Testing on Windows

Prepare the checkout through PM first. With its Python 3.14, build an independent
test environment at a fresh path:

```powershell
python -m pm.build_env --source . --out .venv --group dev --group test
```

The output must not exist. Before regeneration, stop its processes and explicitly
remove only that disposable environment. Do not install into the application
payload or modify a selected dependency generation.

Run the canonical runner through Git Bash:

```bash
scripts/run_tests.sh tests/foo/test_bar.py -v --tb=short
```

The runner discovers `.venv/Scripts/python.exe`, clears credentials and
`PYTHONPATH`, and isolates each test file. For an external test environment,
set `HERMES_PYTHON` to its Python executable. PM shell activation alone does
not supply pytest after the runner clears `PYTHONPATH`.

### Path / Filesystem

**Line endings.** Git may warn `LF will be replaced by CRLF`. Cosmetic — the
repo's `.gitattributes` normalizes. Don't let editors auto-convert committed
POSIX-newline files to CRLF.

**Forward slashes work almost everywhere.** `C:/Users/...` is accepted by
every Hermes tool and most Windows APIs. Prefer forward slashes in code
and logs — avoids shell-escaping backslashes in bash.

**Scratch paths: don't trust `$TMPDIR` in git-bash.** It can be unset in
terminal calls even when the runtime notes say it points at Hermes scratch,
silently sending `curl -o "$TMPDIR/..."` to `/tmp`. Use an explicit
`"$LOCALAPPDATA/hermes/cache/scratch"` path for scratch files.

### Background servers / process management

**Killing the reported background PID can leave the real server alive.**
`terminal(background=true)` reports the shell wrapper's PID; the actual
python/node server is a child. `taskkill` on the wrapper PID leaves the child
listening, so it keeps serving STALE code after you edit the source. Find the
real listener by port and kill that PID: `netstat -ano | grep ":<port>"` -> last
column is the PID -> `taskkill /F /PID <pid>`. After editing a server's source,
restart the actual listening process and re-`curl` an endpoint to confirm the
NEW behavior — a port answering is not proof the new code is running.

**`taskkill` flags from git-bash depend on the MSYS arg-conversion regime.**
With conversion active, MSYS rewrites `/F` into a path and the call fails —
prefix `MSYS2_ARG_CONV_EXCL="*" taskkill /F /T /PID <pid>` (same for
`netstat -ano`, `wmic`). With conversion disabled (some Hermes hosts),
single-slash `/F /PID` works as-is, but double-slash `//PID` passes through
literally and taskkill rejects it ("Invalid argument/option"). Never use
`//`-style flags. Native tools still want `C:/...` paths, not `/c/...`.

**Detached-spawning WindowsApps executables fails with WinError 5.** Python
`subprocess.Popen(..., creationflags=DETACHED_PROCESS|CREATE_NO_WINDOW)` on a
binary under `C:\Program Files\WindowsApps\...` (the Hermes payload's bash,
python, hermes launcher) is denied by package ACLs even with a full path. For
deferred/surviving jobs use `terminal(background=true)` instead of hand-rolled
detached spawns.

**A bare `git` resolved by the bundled Python hits the same wall.**
`subprocess.run(["git", ...])` from `tools/python-*/python.exe` resolves `git`
through PATH to the WindowsApps alias (`...\WindowsApps\NousResearchInc.HermesAgent_...\tools\git-2.56.1+1-win32-x64\ucrt64\bin\git.EXE`)
and `CreateProcess` denies it with `WinError 5`, even though the identical call
works from git-bash. Pass an absolute path outside `WindowsApps`
(`C:\Program Files\Git\cmd\git.exe`) and discard any `shutil.which()`
result containing `WindowsApps`. Applies to every native binary spawned from
that interpreter, not just git.

### Redirecting Hermes directories (junctions)

To make skills/plugins physically live elsewhere (another drive, an Obsidian
vault, a synced folder), junction the Hermes dirs — config cannot move the
install roots (see configuration.md → Install locations). **Exception: the
`plugins` dir must stay a REAL directory inside the home** — the catalog
installer resolves each plugin path and rejects anything outside the home
("plugin publication paths escape or overlap their home"), so a plugins
junction pointing at another volume fails EVERY catalog install. Keep plugins
real in the home and junction the EXTERNAL folder back to it (reverse
direction) so the vault/sync target still sees them. Skills/desktop-plugins
can keep the outward junction. Verified sequence:

1. Move contents cross-volume with robocopy (native forward-slash paths):
   `robocopy "C:/.../hermes/skills" "D:/target/skills" /E /MOVE /R:1 /W:1 /NFL /NDL /NJH`
   — exit codes 0–7 are success (1 = files copied). Move `skills/.hub` too;
   it carries the install lockfile.
2. Create the junction with PowerShell, not cmd:
   `powershell.exe -NoProfile -Command "New-Item -ItemType Junction -Path 'C:\...\hermes\skills' -Target 'D:\target\skills'"`
3. Verify: `Get-Item <path> | Select Name,LinkType,Target`, then
   `hermes skills list` / `hermes plugins list`, then a write-through probe
   (create a file via the Hermes path, confirm it appears at the target).

Pitfalls:

- **`cmd //c "..."` from git-bash can silently do NOTHING (exit 0).** With
  `MSYS2_ARG_CONV_EXCL="*"` set, `//c` stays literal `//c`, cmd ignores it and
  opens interactively — banner prints, command never runs, `&& echo` still
  fires. For junction surgery use Python, which passes args via CreateProcess
  with no MSYS rewriting: `subprocess.run(['cmd','/c','rmdir',path])` (removes
  a junction LINK without touching target contents; never `rmdir /s` on one)
  and `subprocess.run(['cmd','/c','mklink','/J',link,target])`. Or use
  `New-Item -ItemType Junction`. Always verify realpath/LinkType afterward;
  never trust the call's exit status alone.
- **robocopy /MOVE removes the source dir itself once empty** — a following
  `rmdir` fails with "No such file or directory". Check which dirs still
  exist before removing any.
- **The running desktop app manages its own dirs** (e.g. `desktop-plugins`)
  and may delete/recreate them mid-operation — re-check existence immediately
  before creating each junction and retry the missing one.
- If a Hermes update ever replaces a junction with a real directory, move the
  new contents into the target folder and recreate the junction.

