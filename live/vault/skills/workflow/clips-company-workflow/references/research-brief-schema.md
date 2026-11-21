# Research brief + trends state schema (clips-company)

Keys in `company.db` `state` (written by `bots/edd.py`, read by `eddy.py` / `didi.py`).

## edd.trends
Written by `research_trends()` (or a manual web-search pass). Shape:
`{"topics": [...], "keywords": [...], "title_patterns": [...], "hot_moments": [...], "researched_at": "ISO8601"}`
`didi.ensure_fresh_trends()` treats it as stale after 24h and enqueues an `edd` `trend_research` task.

## edd.research_brief
Written by `edd.build_brief()` in the gather path. Shape:
`{"trends": {same as edd.trends}, "grounded": [candidate...], "all_ranked": [candidate...], "brief": "<string research context>", "clip_focus": [...], "researched_at": "ISO8601"}`

## per-task payload.research (the cut brief)
Written by `build_research()` into each `eddy` `clip_job` payload. Shape:
`{"source":"edd","why_hot":[...],"hook":"...","clip_focus":[...],"caption_angle":"...","title_patterns":[...],"hashtags":[...],"description":"...","researched_at":"..."}`

## Writer/reader contract (aligned)
`eddy.load_brief()` reads `edd.research_brief` and pulls `brief['brief']` (-> engine `research_context`)
and `brief['clip_focus']` (-> editing sections). `edd.build_brief()` emits both, so the reader is satisfied.

## The engine drops `research_context` anyway
The Clips Studio `JobIn` schema (`curl -s http://127.0.0.1:8765/openapi.json`) has NO `research_context`
or `trend_basis` field. A probe `POST /jobs` carrying them passes validation (409 queue-full, not 422),
so the engine accepts-and-ignores unknown fields — the brief never reaches the scorer. The supported
direction field is `focus` ("the person's clip direction, in their words", used by `analysis/intent.py`).
To steer the cut, set `engine_payload["focus"]` from the brief; `research_context`/`trend_basis` stay dead
until the engine adds them.

## Verification
After any trend/brief write, read the keys back and confirm non-empty (counts + `researched_at`).
An empty array set is a failure even when the writing call returned success.
