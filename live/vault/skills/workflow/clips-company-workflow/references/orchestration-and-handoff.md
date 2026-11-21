# Orchestration topology + research→edit handoff (clips-company)

Use when debugging "why isn't the pipeline auto-producing clips", "which orchestrator is live",
or "where do eddy clip_jobs come from". Verify against `data/company.db`, not process names or logs.

## Which orchestrator is live
- `bots/natrix.py` is the live dispatch daemon. Evidence in company.db: thousands of
  `tasks` rows with `bot='natrix', kind='dispatch'`; `state` keys `natrix.heartbeat`,
  `natrix.auto.edd`, `natrix.auto.friday`. Its `BOT_SCRIPTS` roster = edd/eddy/didi/dexter/ed/friday.
- `bots/chief_of_staff.py` is LEGACY: `BOT_SCRIPTS` only {vision, summerhouse}; `chief.log` stale.
  It is not the live driver. `vision.py`/`summerhouse.py` belong to this dead path.
- `scripts/orchestrator_watchdog.py` (Startup/JarvisOrchestrator.vbs, single-instance lock 8772)
  relaunches `bots/ed.py` — the ARTIST (thumbnail/art) bot, which idles "Ready for thumbnail/art
  briefs". It is NOT an orchestrator watchdog. `ed.log` / `ed.heartbeat` say nothing about
  orchestrator health.
- natrix auto-enqueues `edd` research_job + `friday` security_job on cadence and dispatches `eddy` when a clip_job task exists (edd's own research run creates those clip_jobs now). natrix itself does not transform edd's candidates.

## The research→edit handoff
- `edd.py`'s main path (gather/ingest/dispatch) bridges to eddy: for each `grounded` candidate it
  runs `build_research(c, trends)`, de-dups, and enqueues
  `add_task(bot="eddy", kind="clip_job", payload={url,title,platform,score,trend_basis,research,campaign})`.
  The completion payload's `handed_to_eddy` counts rows actually enqueued (de-duped), not `ranked`.
- Attach `research` explicitly — `normalize()` does not add it, so a `c.get("research", {})` payload
  carries `{}` and Eddy/Didi lose the brief. This was the gap in the first bridge attempt.
- `campaign` is the single ContentRewards campaign the cut maps to, from `match_campaign(c, watchlist)`
  (see `references/contentrewards-watchlist.md`). It must reach Didi's `post_job` — under
  "one campaign per post ever" a missing or wrong campaign breaks the money path.
- **De-dup must survive a `tasks` wipe.** Seed the skip-set from Eddy's append-only
  `logs/finalize_map.json` (`edd._finalized_keys()`: video ids + full URLs) before the `tasks` scan,
  and match on both the full URL and the `v=` id. A bare `DELETE FROM tasks` otherwise resets the
  de-dup and the next cadence re-enqueues duplicates. (`logs/finalized.txt` holds engine job ids,
  not URLs — not usable for URL de-dup.)
- The URL de-dup matters: without it every cadence tick re-enqueues the same grounded URLs and the
  eddy clip_job table piles up (the engine dedups the actual work, but the queue rows still grow).
- **The finalize path can drop `campaign`.** `logs/finalize_watch.py` builds the `--dispatch` payload
  (job_id/video_id/title/platform/url/research) without `campaign`, so `eddy.finalize_job`'s
  `payload.get("campaign")` is `None` — and that is the path that actually runs for engine jobs.
  Also normalise the shape: `finalize_map.json` stores `campaign` as a string ("Kai Cenat $10K pool")
  while the clip_job payload emits a dict `{streamer,name,url,model,tags}`; pick one (the dict) so Didi
  receives the same shape from both paths.
- `vision.py` (~line 221) still targets `summerhouse`, which is not in natrix's roster → dead path.
- clip_jobs created by hand still happen (`eddy --dispatch`/`--full` self-creates the task); a
  clip_job whose `created_at` is after the last natrix dispatch was hand-queued, not auto-produced.

## Read-only DB health recipe
Run with the project python (`.../pythoncore-3.12-64/python.exe`) against
`file:data/company.db?mode=ro` (uri=True). Queries:
- Heartbeats / auto-state: `SELECT key,value FROM state WHERE key LIKE '%heartbeat%' OR key LIKE 'natrix.auto%';`
- Queue shape: `SELECT bot,kind,status,count(*) n FROM tasks GROUP BY bot,kind,status ORDER BY bot,kind;`
- Who dispatches: `SELECT id,bot,payload,created_at FROM tasks WHERE kind='dispatch' ORDER BY id DESC LIMIT 10;`
  (`payload.bot` = the target bot; `bot` = the orchestrator that dispatched.)
- clip_job provenance: `SELECT id,status,created_at,payload FROM tasks WHERE bot='eddy' AND kind='clip_job' ORDER BY id;`

Interpretation:
- Recent `natrix` dispatch rows + fresh `natrix.heartbeat` = orchestrator ticking.
- A clip_job `created_at` AFTER the last natrix dispatch = hand-queued, not auto-produced.
- `natrix.heartbeat` hours old + dispatch stopped there = daemon idle/stopped; verify before
  relying on the auto-cadence (the artist watchdog will NOT restart it).

## Dashboard (127.0.0.1:8768) — read-only triage
The GideoNatrix OS dashboard (title `Natrix · GideoNatrix OS`; Home/Workflow/Analytics/Revenue/Connect views) serves the company state over HTTP. For health checks prefer its JSON endpoints over scraping the page:
- `GET /bots` — one call returns every bot's counts/busy/last_error PLUS `engine_jobs` (id/status/video) and chief-of-staff `reports`: crew + engine health without opening company.db.
- Also available: `GET /state` (network graph), `GET /analytics` (services up/down, per-agent success rates, engine videos), `GET /bot-tasks?bot=&status=&limit=` (task drill-down).
- Keep triage on the GET endpoints — `/bots-clear`, `/revenue-add`, `/viral-boost` etc. are side-effecting writes.
- A single curl connection-refused is not proof the dashboard is down — it can transiently refuse even while `netstat -ano | grep :8768` shows LISTENING. Retry once before declaring an outage.
- If you read the page via browser `js()`, exclude SCRIPT/STYLE nodes from any text scan — the app inlines its whole JS bundle in the HTML, so a naive leaf-text filter dumps tens of KB of source into context instead of the visible status text.
