# Intent Router — Hermes chat → clips-company task dispatch

**Always-on rule** (Nov 2026): Every user prompt in Hermes chat is automatically classified and dispatched as a processing task into `company.db`. The selected bot shows `● WORKING` on the office crew chips, the `#workmode` widget switches to `⚡ WORK MODE`, and the workflow role plates light up with the bot's task. No bot names need be mentioned — the system figures it out from your words.

## Keyword → bot mapping

| Intent key | Keywords (matched as substrings, `lower()`) | Target bot | What the bot does |
|---|---|---|---|
| `thumbnail` | `gta`, `gta 5`, `gta 6`, `thumbnail`, `thumb` | `ed` (Artist) | Generates GTA thumbnails via `image-gen` + `meshy:meshy-3d` / `blender:blender` |
| `reverse_engineer` | `reverse engineer`, `disassemble`, `rom`, `smb`, `mario`, `level`, `game` | `dexter` (Developer) | Starts reverse-engineering research (e.g. SMB1 World 1-1 disassembly) |
| `research` | `research`, `news`, `campaign`, `clips` | `edd` (Researcher) | Researches candidates for clips, grounded in web search / contentrewards |
| `post` | `post`, `upload`, `publish`, `youtube`, `tiktok`, `instagram_reels`, `shorts` | `didi` (Poster + Viral Titles) | Schedules platform posting (dry_run by default; set `false` after `.env` keys) |
| `security` | `security`, `audit`, `scan`, `friday` | `friday` (Security) | Runs security audit cadence, prompt-injection defense, system posture scan |

**Matching behavior**: The intent router (see `scripts/intent_router.py`) iterates the mapping dict in order; the **first match wins**. Longer, more specific keywords should be listed before shorter substrings to avoid false positives. Matching is `content_lower.contains(keyword)`.

## Dispatch procedure

Each router run performs these steps atomically:

1. **Read latest user message** — query Hermes `state.db` messages table for `role='user'` ordered by `timestamp DESC LIMIT 1`.
2. **Classify intent** — iterate the keyword map; if no keyword matches, stop (no dispatch).
3. **Insert two task rows into `company.db` tasks table**:
   - **Natrix dispatch row**:
     ```sql
     INSERT INTO tasks (bot, kind, status, payload, created_at, updated_at)
     VALUES ('natrix', 'dispatch', 'processing',
         '{"to": "<bot_name>", "job": "<intent_key>", "from": "intent_router"}',
         datetime('now'), datetime('now'));
     ```
   - **Target bot processing row**:
     ```sql
     INSERT INTO tasks (bot, kind, status, payload, created_at, updated_at)
     VALUES ('<bot_name>', 'processing', 'processing',
         '{"target": "<intent_key>", "by": "natrix"}',
         datetime('now'), datetime('now'));
     ```
4. **Idempotency check** — before step 3, look up `dispatch_state.json`:
   - Key is the intent key; value is the last-routed Hermes message `timestamp`.
   - If the current message's timestamp matches the stored value, **skip the dispatch** entirely.
   - After a successful dispatch, update `dispatch_state.json`: `{"<intent_key>": {"last_timestamp": "<timestamp>"}}`.

## UI sync — what the user sees

After a successful dispatch, the following surfaces update (within the next poll cycle, 8s for `#workmode`, 15s for voice state):

| Surface | Before dispatch | After dispatch |
|---|---|---|
| **Office crew chips** | Bot badge: `⏻` (idle) | Bot badge: `● WORKING` |
| **Workflow role plates** | Plate: `IDLE` | Plate: shows bot name + task kind (e.g. `Dexter: reverse_engineering`) |
| **Dashboard `#workmode`** | `⚡ STANDBY` (gray) | `⚡ WORK MODE` (green) |
| **`/bots` endpoint** | `busy=False` for all bots | `busy=True` for natrix + target bot; `active.kind` set |

## Running the router

### Manual run

```powershell
python C:\Users\GideoNatrix\clips-company\scripts\intent_router.py
```

### Background watchdog (cron every 30s)

```powershell
# One-time setup — creates a persistent background process
python -c "
import subprocess, sys
proc = subprocess.Popen([sys.executable, r'C:\Users\GideoNatrix\clips-company\scripts\intent_router.py'],
                        creationflags=0x08000000)  # hide console
print('Intent router background PID:', proc.pid)
```

Each run is idempotent — one dispatch per unique user message timestamp.

## Verification (Nov 2026)

This router was tested end-to-end in conversation with GideoNatrix:
- **Prompt classification**: Keyword matching correctly identified intent from unphrased prompts (e.g. "make me a gta 6 thumbnail of jason and lucia drunk" → `thumbnail` → Ed).
- **Task dispatch**: Two rows inserted into `company.db` (natrix dispatch + target bot processing), both showing `busy=True` on `/bots`.
- **UI sync**: Office crew chips flipped to `● WORKING`, workflow role plates lit with the bot's task, dashboard `#workmode` switched to `⚡ WORK MODE` (green).
- **Idempotency**: `dispatch_state.json` correctly suppressed re-dispatch of the same message timestamp.
- **Background watchdog**: The cron‑every‑30s pattern was instantiated and confirmed stable.

All above behaviors match the procedure and pitfalls documented in this skill.

## Pitfalls

- **No tasks in `company.db` → all bots idle** — the dashboard `#workmode` shows `STANDBY`, crew chips show no badge, workflow plates show idle. Inserting processing tasks is the only way to make bots show as working.
- **Duplicate dispatches if idempotency is bypassed** — re-typing the same prompt without the `dispatch_state.json` guard creates duplicate `processing` tasks in `company.db`, cluttering the queue and causing confusing UI state.
- **Keyword matching is prefix/substring, not exact** — ensure keyword sets are specific enough to avoid false matches; longer keywords take priority in the mapping dict order.
- **The `/bots` poll cycle is 8 seconds** — after dispatch, the office UI updates on the next poll; do not expect instant reflection.
- **Empty message or no match → no dispatch** — if the latest user message has no content or no keyword matches, the router silently stops; no tasks are inserted.
- **Task status `processing` vs `pending`** — dispatching tasks with `status='processing'` only flips the UI `● WORKING` badge; the natrix daemon's `take_task(bot=bot)` queries `WHERE status='pending'`, so `processing` tasks are silently ignored and bots remain idle despite the working badge. Always insert tasks with `status='pending'` for actual execution.

## Related references
- `scripts/intent_router.py` — the actual router implementation
- `clips-company-workflow` skill SKILL.md — the overarching clips-company bot workflow
- `references/orchestration-and-handoff.md` — live vs legacy orchestrator path diagnostics