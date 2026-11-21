# Jarvis dashboard (GideoNatrix-branded multi-view app)

Live app at **http://127.0.0.1:8768**, branded **GideoNatrix** with `logo.png` (user's logo).
Do NOT fake status/analytics or revert the design. Current nav: **TALK** (default), AGENTS OFFICE,
ANALYTICS, REVENUE, CONNECTIONS (was Network), WORKFLOWS, FILES. Brain/Assistant/Account sections were removed
(the brain lives in Talk; connectors live in Connections, **connected-only**).

## Files (C:/Users/GideoNatrix/jarvis-network/)
- `server.py` — serves `app.html` at `/`. Endpoints: `/health` (FAST plain "ok"), `/state`
  (network nodes), `/obsidian` (vault graph), `/bots` (agents office), `/analytics` (real ops
  metrics), `/workflows` (cron jobs.json + pipeline), `/files?root=&rel=` (safe dir browse of
  workspace/vault/home + text preview), `/assistant` (voice/tts/stt/model from config.yaml,
  secrets whitelisted out), `/account` (profile + connectors), `/platforms` (login-based video
  perf). Also serves static `.js` and images (`.png` etc.) from the dir. Node `active` comes
  from REAL checks; `link` nodes read `connections.json` (slug->bool) and are SKIPPED unless
  connected. Badges only where real data exists.
- `app.html` — the multi-view UI (replaces old index.html). `jarvis-brain.js` — 3D orbiting
  vault constellation used by TALK; states idle/listening/speaking/working. Speaking = magnetic
  breath (expand→attract→repeat) rippling outward by graph hops (see Talk design spec). Filters: search/category/type.
- `watchdog.py` — keeps :8768 alive; launched hidden at logon by `Startup/JarvisNetwork.vbs`.
- `logo.png` — user's brand logo (square). Served at /logo.png.

## CRITICAL process lessons (avoid the duplicate/terminal spiral)
- The OmniVoice venv `pythonw.exe` is a LAUNCHER STUB: it re-execs the base interpreter as a
  child. So every logical process appears as a PAIR (venv launcher -> system worker). 2 watchdogs
  + 2 servers = 4 logical = **8 OS processes. That is NORMAL, not a runaway.** Judge health by
  LISTENER COUNT per port (want 1), not raw process count.
- Watchdog health check MUST hit the FAST `/health`, never `/state` (which runs DB+HTTP checks
  and exceeds the timeout -> watchdog falsely thinks server is down -> spawns duplicates).
- Watchdog uses a single-instance lock socket (network :8769, omnivoice :8770); a second watchdog
  fails to bind and exits. Use `pythonw.exe` (never python.exe) so NO console windows open.
- To clean duplicates: kill python processes whose CommandLine matches the script names
  (`watchdog.py|server.py` + `omnivoice|jarvis-network`), then spawn ONE watchdog per service.
  Nothing auto-respawns except the watchdog itself; Startup .vbs runs only at logon.
- OmniVoice watchdog (`D:/OmniVoice/omnivoice_watchdog.py`): same pattern, lock :8770, pythonw,
  checks :8767/health, waits 60s after start for model load. Multiple model copies GPU-OOM and
  crash-loop (the "many terminals" symptom) — keep exactly ONE.

## Talk-to-Jarvis (live chat + voice + conversation management)
Backend proxies the gateway API server (127.0.0.1:8642, Bearer key read from
$HERMES_HOME/.env API_SERVER_KEY — key never reaches the browser). Enable/restart
procedure: hermes-agent skill → references/gateway-api-server.md. Endpoints:
POST /jarvis-chat {message,session_id?} (creates session if needed; reply at
response.message.content), /jarvis-new, /jarvis-delete, /jarvis-folder, /jarvis-rename,
/jarvis-voice {text,voice} (proxies OmniVoice :8767 /tts, returns WAV), /jarvis-stt (raw audio
-> local Whisper text), /jarvis-model {session_id,model}; GET /jarvis-models, /jarvis-voices,
/brain-search, /jarvis-history,
/jarvis-resume?session_id (replays messages). Conversation registry:
`jarvis-conversations.json` {active, convs:[{id,title,folder,preview,ts}], folders} —
NEW CONVERSATION archives the previous chat to History; history rows resume/delete/
move-to-folder.
**Bidirectional session sync:** the gateway session store (GET /api/sessions, paginated
{data,has_more}) is the SINGLE source of truth — Hermes desktop/CLI sessions are `local-*`,
dashboard sessions are `api_*`, both in one store. `jarvis_history()` reads that list (skip
hidden/is_internal_child/empty-stubs), converts epoch last_active→ISO for the frontend's
slice(11,16), and overlays folder metadata from the local registry. So Hermes sessions appear
on the dashboard and vice-versa automatically; delete/rename already hit the gateway.
**Never pass a `local-*` id to `/api/sessions/<id>/chat`** — the gateway only knows `api_*`
and returns 409; jarvis_chat must reuse the api_* id returned by the previous reply or create
a fresh gateway session (the conversation registry's `active` may hold a local-* id). Show a
source badge (🖥 hermes / 📊 dashboard) + message_count per history item. jarvis_folder upserts
so Hermes sessions can be filed too. Frontend drives brain states from the request lifecycle
(working→speaking while WAV plays→idle), voice toggle button; agent runs can take
minutes, so keep timeouts generous and show a thinking indicator.

## Brain retrieval (scoped RAG) — answer from the right section, fast
When the user asks about a topic ("the media section"), pull the matching vault notes directly
instead of letting the agent search everything (email/plugins/etc). In server.py:
- `brain_index()` caches every vault note {path,title,section,folder,heads,text} (~2 min TTL).
  Section = top folder, or the skill category for `skills/<cat>/...`.
- `brain_search(q, section?, limit)` ranks: exact section > section substring > title > folder >
  headings > body term-count; stopword-filter the query. Keeps "media" in media/social-media and
  never drifts to unrelated folders. Exposed at `/brain-search?q=&section=`.
- In `jarvis_chat`, if the top hit score >= ~10, read the top ~3 notes (trim ~1400 chars each) and
  prepend them as context ("answer from these, don't search elsewhere") before calling the gateway.
  Return `brain_hits` so the UI shows "📚 from your brain: <paths>". Injecting context avoids broad
  tool searches -> faster replies. Only inject on a strong section/title match so casual chat isn't padded.

## Control-panel sync + two-effect hover/select (UI conventions)
- **Switch intents must move the panel.** When the user asks Jarvis (typed or via mic) to change
  voice/model, detect the intent in `sendTalk` (`trySwitchIntent`), fuzzy-match the target against
  the loaded dropdown options, then UPDATE the dropdown + state: voice -> `curVoice` + `voicesel` +
  persist to localStorage; model -> `modelsel` + `/jarvis-model`. A backend-only switch that leaves
  the panel stale is a bug. Handle locally and skip the LLM round-trip for speed.
- **Two distinct effects everywhere interactive:** HOVER = transient highlight (glow/ring/label,
  follows the mouse); SELECT = persistent, stronger marker (pulsing ring on brain nodes + info tag
  "name · type" + highlighted edges; pink left-bar + tinted bg on sidebar history/nav). Click toggles
  select; click empty clears. Keep hover and select visually unmistakable.

## Dashboard smoothness / perceived performance (app.html + jarvis-brain.js)
- **Pause off-screen canvases:** makeBrain's loop() checks `canvas.offsetParent===null`; when hidden it
  drops rAF and re-checks via setTimeout(300ms) instead of running N² physics. resize() re-kicks the loop
  on show. Without this, BOTH brains (talk+obsidian) burn CPU even when their view is hidden -> jank.
- **Skip hidden re-renders:** tickNet() returns early if `#net.offsetParent===null` (don't rebuild the SVG
  every 4s while Network is off-screen).
- **Instant tab re-switch:** `jfetch(url,ttl=3000)` TTL cache; the load*() views use it so revisiting a tab
  renders cached data immediately instead of waiting on a fetch. Keep raw fetch for live polls.
- **Satisfying transitions:** `.view.on{animation:viewIn .32s}` (fade+rise+settle) + staggered cardIn on
  .asec/.botcard/.pcard; `.nav a:active{transform:scale(.94)}` springy press. Honor prefers-reduced-motion.
- **Stale-server trap:** a long-lived server.py instance keeps OLD code after you edit; killing it needs the
  RIGHT regex (`jarvis-network.server\.py` — ONE backslash, not `..`). Verify the 8768 owner's CreationDate;
  an old pid means old code. Natrix's WORKING badge = processing>0 OR a dispatch within 45s (bots_office).

## Fast paths, live thinking, voice quality, web, STT
- **Weather fast path:** `jarvis_weather(q)` uses Open-Meteo (no key): named place via geocoding
  ("weather in London") else IP geolocation (ip-api.com). In `jarvis_chat` a weather regex returns
  instantly (`fast:"weather"`) — no slow LLM round-trip. Also GET /weather?q=.
- **Live thinking feed:** `_ACTIVITY {steps,done}` + `_act()` record the REAL pipeline steps
  (understand → weather/brain search → found N notes → model). GET /jarvis-activity; frontend polls
  ~500ms while awaiting /jarvis-chat and shows "💭 <last steps>". The gateway chat POST is opaque
  (keys: object/status/session_id/message/usage/runtime) — no token/tool stream — so show the real
  steps you control, never fabricated reasoning.
- **Web access is already live:** the gateway agent is a full Hermes (web_search/web_extract/terminal);
  verified it fetches real current pages. Don't rebuild web — it works.
- **Voice quality:** OmniVoice NUM_STEP=32 (16 was thin/robotic). Higher = better fidelity, ~2x slower.
  Restart OmniVoice to apply. Can't hear it yourself — generate a sample WAV for the user to judge.
- **Local Whisper STT:** faster-whisper in the OmniVoice venv needs av==12.3.0 (av>=19 drops
  metadata_errors) + os.add_dll_directory(torch/lib) so ctranslate2 finds cublas64_12.dll. Pre-warm
  the model in a thread at server startup (~41s load) so the mic transcribes in ~1s. /jarvis-stt
  accepts raw audio bytes (MediaRecorder webm), NOT the browser Web Speech API (Brave blocks it).

## Local-model resilience (cloud tokens run out -> stay smart)
- Goal: when qwen4-max quota dies, keep Jarvis working AND accurate on weak local models.
- `fallback_providers` (set via `hermes config set fallback_providers '<json list>'`): custom
  qwen2.5:14b-8k @ base_url http://localhost:11434/v1. Auto-switches on 429/5xx/auth, per-turn,
  preserves conversation. Verify each entry warm via POST /v1/chat/completions (see OOM note).
- Local alias model.aliases.local-qwen -> custom @ ollama /v1. /jarvis-models appends a "Local (Ollama)"
  group read from ollama /v1/models (option values = local-<name> aliases). Drop a stale alias with
  `hermes config unset model.aliases.<name>` (config set rejects an empty/non-mapping value).
- **The gateway CACHES config**: new aliases/fallback only activate after a gateway restart. Restart is
  gated (refuses during a live turn) and needs user approval; schedule `sleep 20; hermes gateway restart
  --yes` in background AFTER the turn ends. Until restart, alias model-switch returns provider:"" +
  status:failed.
- Weak models can't match cloud reasoning; quality comes from scaffolding: scoped brain-RAG with a strict
  "answer ONLY from these notes, don't invent" prompt + fast paths (weather/switch) that skip the model.
- RTX 3060 12GB: qwen2.5:14b q4 (~9GB) fits; a 27b does NOT (CPU-crawls). No ollama CLI on PATH — pull via
  the running server: POST http://127.0.0.1:11434/api/pull {"name":...,"stream":false}.
- **OOM trap:** the engine sets OLLAMA_CONTEXT_LENGTH=65536; a 14b model's 64K KV cache OOMs
  ("failed to allocate ... kv cache"). Fix: derive a model with a baked context — POST /api/create
  {"model":"qwen2.5:14b-8k","from":"qwen2.5:14b","parameters":{"num_ctx":8192}} (this ollama wants
  from+parameters, NOT name+modelfile). Point fallback/alias at qwen2.5:14b-8k. Verify each model via
  POST /v1/chat/completions (the gateway's endpoint). `hermes fallback check --live` loads entries in
  PARALLEL -> thrashes the 12GB GPU and times out; don't trust it here, test models one at a time.
- **ollama derived models SHARE the base blobs.** A `from`-derived model reuses the base weight files, so
  disk = union of blobs, not the sum of model sizes. `DELETE /api/delete {"name":<base>}` removes the
  manifest but frees ~0 while a derivative still references the blobs; remove derivative + base together to
  free space. After any delete, re-verify the kept model still answers via /v1/chat/completions.

## Google Drive crash-recovery backup (vault + dashboard)
- rclone (winget Rclone.Rclone) remote `gdrive` -> account gideonatrixclipping@gmail.com; token in
  %APPDATA%\rclone\rclone.conf (never echo it). Backs up to gdrive:JarvisBackup/{obsidian-brain,dashboard}.
- `drive_backup_watchdog.py` (jarvis-network): single-instance lock :8771, pythonw, checks a
  file-count+max-mtime signature of vault+dashboard every 45s and runs `rclone sync` on change.
  Excludes *.log/*.pyc/*.wav/__pycache__, uses --skip-links (vault/plugins is a junction). Auto-start
  via Startup/JarvisDriveBackup.vbs. Log: drive_backup.log. Restore: rclone copy gdrive:JarvisBackup/<dst> <local>.
- rclone's SHARED client_id is being retired during 2026 -> throttled/slow listings. For reliable
  long-term backups make a custom client_id (rclone.org/drive/#making-your-own-client-id).
- Bash gotcha: `--exclude *.log` inside an unquoted var gets glob-expanded by MSYS against cwd;
  quote every --exclude pattern. OAuth: `rclone authorize drive` (background, output to file), user
  logs in, then parse the token JSON into rclone.conf without displaying it.

## Viral Studio + analytics database (professional social analytics)
- `analytics.db` (SQLite, jarvis-network): channels, videos(id,title,thumbnail,url,views,likes),
  snapshots(ts,views,watch_hours,subs), viral(video_id,options JSON). Real DB, not JSON.
- Endpoints: GET /studio (channels+videos+viral+yt_key flag); GET /youtube-sync?channel=<id>
  (YouTube Data API v3 pulls uploads+stats+thumbnails into DB); POST /viral-boost {video_id,context}
  (gateway LLM writes 3 titles+caption+hashtags, stores in viral).
- YouTube key: YOUTUBE_API_KEY in jarvis-network/.env. FREE API key, NO banking/billing —
  console.cloud.google.com: enable YouTube Data API v3 -> Credentials -> Create API key (NOT OAuth).
  The key shows ONCE in an "API key created" dialog — grab it via the copy icon + clipboard (see
  computer-use skill: never OCR a key from pixels), then write .env. Channel pinned by ID
  (GideoNatrix Reacts = UCdvlBTG8XsqVvC4qGfnWZoA; also GideoNatrix = UCp7KJTG9yRruUMhGCNie7VQ).
  **One key covers ALL channels.** Multi-channel endpoints: /youtube-channels, /youtube-add-channel?id=
  (UC id or URL), /youtube-remove-channel?id=, /youtube-sync-all; channels schema (id,platform,name,
  connected,last_sync). Frontend #ychannels manager + loadChannels/addChannel/removeChannel/syncOne/
  syncAllChannels; loadStudio shows channel+likes per card. **Never OCR a key or channel ID from pixels**
  (vision misreads l/I/0, n/m, z/2 and truncates with "…"): user clicks copy -> read clipboard via a .ps1
  (bash eats $var in -Command), validate ^AIza[0-9A-Za-z_-]{35}$, write .env, report only length. Confirm
  channel IDs via Data API search?type=channel before trusting; "Channel not found" w/ valid key = wrong ID.
- Platform reality: YouTube=free API; TikTok=dev-app approval; IG/FB=Meta Graph API+business acct;
  X=paid API. So TikTok/IG/FB/X use browser-sync (read logged-in session); YouTube uses the API.
- Viral Studio UI in Analytics: video cards w/ thumbnail+views+pink titles+caption+green hashtags,
  Regenerate boost + Sync YouTube buttons. loadStudio()/boostVideo()/syncYouTube().

## ContentRewards — second clip-revenue stream (vision researches it)
- contentrewards.com = clipping marketplace: brands fund campaigns, you post a clip from a connected
  account and submit the post URL **within 30 min**; one campaign per post ever. CPM ~$1/1K views, ~$200
  cap/clip, 10% creator fee; pool campaigns split a budget by view share. Payouts ~every 10 days via Whop.
- **Discover (contentrewards.com/c/discover) is PUBLIC but JS-rendered** -> scrape with browser_exec
  (web_extract/urllib won't get campaigns). Extract a[href*="/c/campaigns/"] cards. Submissions page
  (/c/submissions) needs login. Saved to vault `Clips/contentrewards_campaigns.json` (+ readable .md):
  {source,scraped,campaigns:[{name,agency,model,rate_per_1k|pool,budget_left,clippers,tags,url}]}.
- `bots/vision.py::research_contentrewards(store)` loads that JSON, stores it in state
  (vision.contentrewards) and prints the top GTA6/Kai/IShowSpeed campaigns ranked by payout; called in
  the --gather branch. Refresh = ask Jarvis to re-scrape Discover. ~22 live GTA VI campaigns (~$86K) match
  our clips. Posting stays dry-run until platform keys + ContentRewards account connection are set.

## Analytics honesty + the professional target
`/analytics` returns REAL service health, agent task counts/success rates, and engine videos.
**View counts are NOT fabricated.** `/platforms` lists YouTube/TikTok/Instagram/X/Facebook; synced
data lives in `video_perf.json` (per-platform connected/last_sync/channel/channel_id/metrics/videos),
surfaced via `_video_perf_summary()`.

**User's standing spec:** TubeBuddy-style — real-time stats, multi-account (log out / connect another
account and see ITS stats), video **thumbnails** for performing videos, and a **real database** (not a
one-off JSON). User wants a "just log in" experience, NOT manual API-key creation, and does not want
the browser constantly hijacked to recapture.

**Why "just log in" works for TubeBuddy but needs setup here:** TubeBuddy pre-built its OAuth app, so
users only authorize. A personal Jarvis needs that OAuth app created ONCE (Google Cloud consent screen
+ client). A **YouTube Data API key needs NO banking/billing** (free ~10k units/day); a banking prompt
during setup is a skippable trial offer, not a requirement. True real-time + silent background sync
requires this API/OAuth route; browser capture is only a snapshot.

**Validated snapshot method (no API):** drive the user's REAL logged-in Brave with computer_use
(browser_exec's managed profile lacks their logins). Navigate to the channel's PINNED analytics URL
`studio.youtube.com/channel/<channel_id>/analytics/...` — pinning channel_id means switching channels
in the browser can't corrupt the data; store channel_id + analytics_url in video_perf.json. Read
metrics/thumbnails from the capture, write video_perf.json. It briefly fronts the browser, so prefer
on-demand or low-frequency sync, NOT constant recapture. See computer-use skill for the fresh-tab /
foreground / popup-capture mechanics. Never invent view numbers.

WORKFLOWS/FILES/ASSISTANT/ACCOUNT are fully wired to real data (not mockups). ASSISTANT/ACCOUNT
must whitelist config fields — never expose api_key/token/password values.

## Verify / repair
```
curl -s http://127.0.0.1:8768/health      # ok
curl -s http://127.0.0.1:8768/analytics   # services/agents/videos
curl -s http://127.0.0.1:8767/health      # voice ok
```
If a service is down its watchdog restarts it (~15s; voice ~60s for model). Agents dashboard
:8766 = clips-company/scripts/dashboard.py; orchestrator = clips-company/bots/natrix.py
(daemon). If those die, relaunch detached with pythonw (cwd=clips-company for natrix).

## Network nodes: auto-discover plugins + MCPs (no hardcoding)
The user wants every enabled plugin/MCP (REA, Blender, Meshy, and future ones) to appear in Network
automatically. `capability_nodes()` reads $HERMES_HOME/config.yaml (yaml) and appends one node per
`plugins.enabled` entry (kind=plugin, active=True). MCP servers are **connected-only**: SKIP any
`mcp_servers` entry whose `enabled` is false (a disabled MCP like Dropbox must not clutter Network);
enabled ones get kind=mcp, active=True. Also append a **Google Drive** node (kind=drive, icon=folder)
when the rclone `gdrive` remote is configured — `_gdrive_connected()` checks rclone.conf for `[gdrive]`
+ `refresh_token`. Title-case labels (override map for REA/Blender/Meshy); reuse existing icon glyphs
(spark/grid/folder) so renderNet needs no change. snapshot() does `out.extend(capability_nodes())`.
The **Bots badge = count of DISTINCT bots with a `processing` task** (busy bots, 0-3), not the raw
pending-task count — a task count on a "Bots" node reads as a bug to the user.

## The cul-de-sac crew (bot identities, 2026-11-20 rename)
clips-company bots were renamed + split into 7 (config.yaml keys = lowercase names; files bots/<name>.py):
- **edd** (was vision) — research VODs + ContentRewards campaigns; hands clip_job to eddy.
- **eddy** (was summerhouse) — EDITING ONLY (submit/poll/fetch clips via engine); hands post_job to didi. Posting/scheduling removed.
- **didi** — posting + viral title re-editing (gateway LLM -> analytics.db viral; posting credential-gated dry_run).
- **dexter** — development (web/app/game); plugins blender+meshy+rea. Two modes: plan (default, one-shot gateway draft -> vault Development/) and **build** (`dev_job` payload `mode:"build"`): fast-submit spawns a detached `--build-worker <task_id>` (DETACHED_PROCESS|CREATE_NO_WINDOW, log Development/<name>/worker_<id>.log) that drives a PERSISTENT gateway-agent session via `core.gateway.gateway_build` (timeout up to ~3600s, session kept alive for resume) and completes/fails the task itself; worker pid+create_time in state `dexter.worker.<task_id>`, status file worker_status_<id>.json. natrix sweeps dead workers each cycle (pid gone or create_time mismatch -> fail task). Use build mode for real multi-step dev jobs — the gateway agent has full Hermes tools incl. REA via tool_search.
- **ed** (was jimmy, 2026-11-20) — thumbnails/images/art; gateway art direction -> vault Art/; raster gen gated on IMAGE_API_KEY/MESHY_API_KEY.
- **friday** — security; guard audit + Defender/firewall posture + secrets scan -> vault Security/.
- **natrix** (was ed/chief_of_staff, renamed 2026-11-20) — orchestrator; BOT_SCRIPTS dispatches to the 6 workers. Daemon: `pythonw bots/natrix.py daemon` (cwd clips-company). Assistant persona is ALSO Natrix (was Jarvis→Ed): SOUL.md, dashboard titles, wake words ['yo natrix','hey natrix','yo, natrix','natrix'], HOLO chip NATRIX / 'J Natrix mode'. DB migrated: tasks/reports/state ed→natrix THEN jimmy→ed (order matters). Rename is complete in code: interval reads config['natrix'].assign_interval_s (NOT ed), dispatch rows are bot='natrix', heartbeat key natrix.heartbeat, and bots_office's dispatch-busy check matches name=='natrix' — keep all four aligned or the daemon crashes / the wrong bot shows WORKING.
Each bot has a `capabilities:` block in config.yaml (skills/tools/plugins/connectors/access) shown in Agents Office.
Migration: UPDATE tasks SET bot=<new> WHERE bot=<old>; state keys <old>.* -> <new>.* — and update the CODE too (config keys, dispatch attribution, heartbeat, dashboard busy-checks), not just the DB. Restart the orchestrator: pythonw bots/natrix.py daemon (cwd=clips-company).
**Agent Security Guard** plugin (agent-security-guard-plugin) is installed + hooks Hermes (prompt-injection shield, secret-egress block, hash-chained audit: `python -m agent_security_guard audit --verify`). friday-security-ops skill in vault.
**Gotchas:** server.py imports yaml INSIDE helper functions, not module scope — any new function using yaml must `import yaml` locally. Bot LLM calls via `core.gateway.gateway_chat` create+chat+delete a gateway session; `POST /api/sessions` can 400 transiently while another turn is live — retry with backoff (≈3 attempts), never treat one 400 as permanent or silently return an empty result. bots_office reads capabilities from clips-company config.yaml. Killing jarvis-network: kill ALL server.py pids (launcher+worker pairs / duplicates) then let the :8769 watchdog relaunch one.

## Talk view + design spec (current truth)
Assistant is **Natrix** ("Talk to Natrix"; renamed Jarvis→Ed→Natrix). FINAL THEME (user settled here after orange→holographic→aurora
experiments, all reverted): **WHITE/light sidebar (#f1f1f1) + PINK primary** (--pink:#f06292,
--pink2:#ff4fd8, vivid #e91e8c) **+ a little LIGHT BLUE** (#7dd3fc/#bae6fd: newconv pink→blue gradient,
active-nav blue inner glow, folder header, topbar underline, listening pill). Dark center canvas.
Do NOT re-orange/re-cyan/re-holographic unless asked. Popped-out dock windows (`?dock=`) share the skin.
- **Layout:** the brain constellation fills the Talk CENTER. Right column top→bottom = elemental orb →
  hologram clock+weather → SYSTEM perf → ZAR⇄USD 30-day graph+converter → brain FILTERS
  (`tq/tcat/ttype` → `tBrain.setFilter`, placed UNDER the currency). The orb is a small side widget;
  there is NO orb↔brain center swap anymore (that earlier design was superseded).
- **Elemental orb** (`jarvis-orb.js::makeOrb`): layered magical sphere = additive bloom halo + off-center
  hot-core gradient + animated internal pattern + bright rim + specular gloss + orbiting shards +
  twinkling sparkles. States map to elements: idle=nature(green veins), listening=water(cyan cells+ripples),
  speaking=arcane(magenta glowing cracks+heartbeat), working=molten(fire flow bands+fast orbit).
  `setJarvisState` drives `window.edOrb`.
- **Brain core stays the ORIGINAL simple glow** (radial gradient + white center). **Speaking = COMPACT
  + a 3% rhythm push**: an eased render-time radial scale `compactCur` gathers nodes to ~0.68 of their
  distance from the core while speaking (back to 1 otherwise); on top, the core's heartbeat PUSHES each
  node outward just `0.03*magPulse(n)` (hop-delayed) then returns to rest on the off-beat. Node swell/glow
  also follow `magPulse(n)`. Do NOT mutate n.x/y/z by k>1 each frame (compounds into outward drift — old bug).
  `magPulse(n)=heartbeat(clock-n.hop*0.11)`; `speechBreath()` reads `window.__speechLevel` (Web Audio RMS).
- **Cyberpunk font:** Orbitron (variable woff2) vendored in `jarvis-network/fonts/orbitron-400.woff2`,
  served by server.py `.woff2` route (parent must == HERE/fonts). @font-face weight 400 900; applied to
  .brand b / .nav a / .topbar / .hist / .asec h4 / .hfolder. Body stays Inter. Bump script ?v= when editing JS.
- **JS cache trap:** app.html loads `jarvis-brain.js?v=…` / `jarvis-orb.js?v=…` — bump the ?v= tag when
  editing those files or the browser serves stale JS (HTML ?cb= alone does NOT bust the script cache).
- **Right-column endpoints:** `/weather` (Johannesburg default -26.2041/28.0473; IP geo mis-resolves to
  Cape Town), `/system-perf` (psutil + nvidia-smi), `/currency-history` (frankfurter.dev ECB 30-day series,
  canvas area chart), `/currency` (open.er-api.com live). `.perf-box,.cur-box{overflow:visible}` so the GPU
  row isn't clipped.
- **Responsive trap:** `@media(max-width:900px)` stacks the grid; the browser harness defaults ~784px →
  `cdp('Emulation.setDeviceMetricsOverride',width=1440,height=900,...)` before screenshotting the desktop
  layout, then `vision_analyze` to verify.
- **HTML edits need NO server restart** (server reads app.html fresh each request); only server.py edits
  need kill + watchdog relaunch. To fully rewrite a file the write_file/patch stale-guard blocks (created
  earlier, kernel since compressed), write via execute_code `Path.write_text`.

## Live session sync + thought stream
- `/session-activity` = 3 recent non-cron sessions w/ last messages; sidebar **LIVE NOW** polls 5s and sits PINNED at the sidebar BOTTOM (after the user card); `#histlist{flex:1;min-height:0;overflow-y:auto}` scrolls internally so LIVE NOW stays visible without pushing past the viewport.
- `/session-stream?session_id=` = ordered items from gateway messages: `reasoning_content`→thought, `tool_calls[].function`→tool, `tool_name`+content→result. `showSessionStream(id)` opens auto-refresh(2s) modal styled like Hermes activity log (purple thought/orange tool/gray result). This is "see what the active session is doing".
- **Agents Office drill-down:** `.bcnt onclick=showBotTasks(bot,status)`; `/bot-tasks?bot=&status=` returns tasks w/ parsed result summaries.
- **Session delete/list sync:** `jarvis_history` excludes `source=='cron'` (91 cron runs were inflating the dashboard vs Hermes's 4). Gateway store is source of truth; delete hits gateway DELETE.

## Trend-aware crew + Didi performance watchdog
- **Edd** `research_trends` via `core.gateway.gateway_chat` (works standalone)→`edd.trends` state + vault `Clips/GTA6_trends.md`; `--trends` + `trend_research` kind; clip_job annotated `trend_basis`.
- **Eddy** `submit_job` reads `edd.trends`, logs basis, carries into poll_job.
- **Didi** `viral_boost(title,id,trends,reasons)` trend-aware; `ensure_fresh_trends` queues Edd if >24h stale; `performance_watch` flags underperformers (low views-for-age, eng<2%, stalled growth via `perf_history`, below median), 24h cooldown (`perf_actions`), worst-first cap `max_fixes_per_run`, platform update **dry_run**. Kind `performance_watch`.

## Hand-gesture deck: HOLO (replaced barehands 2026-11-20)
barehands was REMOVED; now use **holo-gestures** (zubair-trabzada) cloned to `C:/Users/GideoNatrix/holo`, port **4890** (`HOLO_PORT`). Self-hosted MediaPipe in `vendor/` (offline-safe), **Ed mode** (J; renamed from JARVIS — visible chip/legend say ED, internal var/class names kept), effects (F), Smithsonian .glb props in `props/`. **Recolored teal→orange** to match the dashboard (bulk rgba/hex map swap: 125,255,217→249,115,22 etc.). Config `holo.json {"folder":"<vault>"}`; `/api/tree` returns `[{kind:folder,name,files:[{title,body,full}]}]` (subfolders→orbs, one level deep). Dashboard Hands dock + `/bh` proxy + `ed-state` bridge all target 4890. Desktop launcher `Ed Holo.bat`. **Drive backup MUST exclude these models:** `drive_backup_watchdog.py` RCLONE_EXCLUDES now skips *.glb/*.gltf/*.wasm/*.task/*.bin/*.onnx/*.gguf/*.safetensors/etc + vendor/** + props/** + `--max-size 40M`. HOLO lives OUTSIDE the backup scope (only vault + jarvis-network sync), so its ~50MB models never upload. Verified zero model files on gdrive:JarvisBackup.

## Dashboard nav + docks (2026-11-20 cleanup)
Nav is now **Talk, Agents Office, Analytics, Revenue, Connections(was Network), Workflows, Files** — Brain/Assistant/Account sections REMOVED; **Web dock REMOVED** (user opens Brave directly). The brain constellation lives in Talk center with its filters (search/category/type = `tq/tcat/ttype` → `tBrain.setFilter`) moved into a `.talk-fbar`. Files: `fClick` on a file sets rel + `loadFiles()` → full preview + back + open-raw-in-tab. **Pop-out docks:** any view can open as a standalone OS window via `app.html?dock=<ed|web|brain|barehands|analytics|bots>` (`bootDockMode`); app-dock taskbar buttons call `openWin(kind)` (floating iframe window) and `popOut(kind)` (window.open → drag to another monitor). Floating windows + Ed dock are manually resizable (`resize:both`). **Pitfall:** `const DOCK_MODE` must be declared BEFORE the `if(DOCK_MODE)bootDockMode()` call (TDZ otherwise); server HTML route must strip query (`self.path.split('?')[0] in ('/','/app.html')`).

## Revenue tracker (real ledger, all platforms)
`revenue` table in analytics.db (platform/amount_usd/date/source/note/status paid|pending/ts).
Endpoints GET /revenue (summary: total/paid/pending/this_month/by_platform/12-mo series + live ZAR
conversion), POST /revenue-add {platform,amount,currency USD|ZAR,date,status,note} (ZAR auto-converted
at live rate), POST /revenue-delete {id}. Platforms: YouTube/ContentRewards/TikTok/Instagram/Other.
UI: nav REVENUE → summary cards + earnings bar chart + per-platform bars + log-earnings form + entries
list w/ delete. Manual ledger until platform APIs/OAuth connected — NEVER fabricate earnings; test
entries must be deleted before handing back.

## Connectors
Run `manage_connections action=status` for the REAL catalog (Gmail/Drive/YouTube/social are
usually absent). Connect via `action=connect`, then set slug->true in connections.json so the
node appears in Network. A connect settling not_connected/skipped = user did not authorize;
leave it out, don't re-mint. Never mark active unless genuinely connected.
