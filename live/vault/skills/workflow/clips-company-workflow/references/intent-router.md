# Intent Router — Hermes chat → clips-company task dispatch

**Always-on rule** (Nov 2026): Every user prompt in Hermes chat is automatically classified and dispatched as a processing task into `company.db`. The selected bot shows `● WORKING` on the office crew chips, the `#workmode` widget switches to `⚡ WORK MODE`, and the workflow role plates light up with the bot's task. No bot names need be mentioned — the system figures it out from your words.

## Keyword → bot mapping

|| Intent key | Keywords (matched as substrings, `lower()`) | Target bot | What the bot does |
||---|---|---|---|
|| `thumbnail` | `gta`, `gta 5`, `gta 6`, `thumbnail`, `thumb` | `ed` (Artist) | Generates GTA thumbnails via `image-gen` + `meshy:meshy-3d` / `blender:blender` |
|| `reverse_engineer` | `reverse engineer`, `disassemble`, `rom`, `smb`, `mario`, `level`, `game` | `dexter` (Developer) | Starts reverse-engineering research (e.g. SMB1 World 1-1 disassembly) |
|| `research` | `research`, `news`, `campaign`, `clips` | `edd` (Researcher) | Researches candidates for clips, grounded in web search / contentrewards |
|| `post` | `post`, `upload`, `publish`, `youtube`, `tiktok`, `instagram_reels`, `shorts` | `didi` (Poster + Viral Titles) | Schedules platform posting (dry_run by default; set `false` after `.env` keys) |
|| `security` | `security`, `audit`, `scan`, `friday` | `friday` (Security) | Runs security audit cadence, prompt-injection defense, system posture scan |

**Matching behavior**: The intent router (see `scripts/intent_router.py`) iterates the mapping dict in order; the **first match wins**. Longer, more specific keywords should be listed before shorter substrings to avoid false positives. Matching is `content_lower.contains(keyword`).

## Team routing (multi-specialist briefs)

`route_message` is not limited to the single-bot map above. `plan_team(content)` applies `DOMAIN_RULES`; when the brief carries a combined signal (`and` / `then` / `also`) AND at least two matched domains, it queues a `natrix` `orchestration` parent plus one **dependent** specialist task per matched bot (order = rule order, dependencies chained). The dashboard chat path (`route_dashboard_task` → `_conversational_build_project`) adds a read-only plan first: `preview_project_plan(content)` + `assess_project_pilot_readiness(...)`, then `route_message(...)` + `register_approved_project(...)`.

- Domains: `ed` = design/art/thumbnail, `dexter` = build/code/website/app, `friday` = security/audit/vulnerability phrases only. **A brief asking for "Designer, Developer, QA" routes `ed` + `dexter` only — `friday` is never selected without an explicit security keyword**, so a QA stage must be added by hand (see `multi-agent-automation-pipeline` → `references/office-project-tracking.md`).
- Preview without touching the queue: `python -c "import sys;sys.path.insert(0,r'C:/Users/GideoNatrix/clips-company/scripts');import intent_router as ir;import json;print(json.dumps(ir.preview_project_plan('build a cyberpunk portfolio website and test it'),indent=1))"`

## Dispatch procedure

Each router run performs these steps atomically:

1. **Read latest user message** — query Hermes `state.db` messages table for `role='user'` ordered by `timestamp DESC LIMIT 1`.
2. **Classify intent** — iterate the keyword map. If no keyword matches, set `intent_key="direct"` and `bot_name="natrix"` (the router still dispatches a natrix task so the office UI shows Natrix working while the user is prompting); then proceed to step 3. Otherwise, use the matched intent key and its target bot from the map.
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
5. **UI sync** — after a successful dispatch, the office crew chips show `● WORKING` for busy bots; workflow role plates light up with the target bot's task; `#workmode` widget reflects `running=True` when any bot is busy.

## UI sync — what the user sees

After a successful dispatch, the following surfaces update (within the next poll cycle, 8s for `#workmode`, 15s for voice state):

|| Surface | Before dispatch | After dispatch |
||---|---|---|
|| **Office crew chips** | Bot badge: `⏻` (idle) | Bot badge: `● WORKING` |
|| **Workflow role plates** | Plate: `IDLE` | Plate: shows bot name + task kind (e.g. `Dexter: reverse_engineering`) |
|| **Dashboard `#workmode`** | `⚡ STANDBY` (gray) | `⚡ WORK MODE` (green) |
|| **`/bots` endpoint** | `busy=False` for all bots | `busy=True` for natrix + target bot; `active.kind` set |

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
