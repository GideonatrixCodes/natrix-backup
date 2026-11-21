# ContentRewards streamer watchlist (clips-company)

Use when the user wants research/gather keyed to the clipping campaigns he joined, or when
"watch for new VODs from those streamers".

## Source + schema
`D:/mysecondbrain_gideonatrix/mysecondbrain/Clips/contentrewards_campaigns.json` — written by the
Discover scrape. Top-level `{source, scraped, note, campaigns:[...]}`; each campaign has
`{name, agency, model, pool|budget_left, rate_per_1k, clippers, tags, url}`. There is NO `streamer`
and NO `joined` column — the creator lives only inside `name`.

## Parse creators out of the name
`edd.parse_streamers(name)`: split on `/` and ` x `, drop noise tokens (gta, 6, vi, marathon,
campaign, clipping, clips, pool, stream, cpm, x, and, the, with, part, of) and brand partners
(puffco, expedia, 1win), strip `$...` money tokens and edge punctuation, then join what remains.
One campaign can yield two creators ("Lysium/Benji Ramos Clips", "Dasgasd3m x RUCKUS | GTA 6").
20 campaigns -> 22 creators.

## Persisted watchlist
`edd.research_contentrewards()` writes `edd.watchlist` = `{count, streamers:[{streamer, campaign,
url, model, tags, joined}]}`. `joined` is `null` until the joined file exists.

## Joined filter
`D:/mysecondbrain_gideonatrix/mysecondbrain/Clips/contentrewards_joined.json` — `{"joined": [campaign
name, ...]}` (a bare list also works). `edd.load_joined()` reads it; `load_watchlist()` sets
`joined:true` for listed campaigns, `false` for the rest. `gather_candidates` skips `joined is False`
entries, so declaring the joined set narrows the watch to the paying campaigns.

## Gather wiring
`gather_candidates` appends `<streamer> GTA 6 VOD stream` (limit `edd.streamer_query_limit`, default 3)
per watched creator, de-duplicated by lowercased streamer, alongside the configured `search_queries`
(limit `max_candidates_per_run`). Verify construction by stubbing `edd._hermes_gather` and capturing
the queries rather than trusting a live search.

## Ranking note
`model` distinguishes `pool` (fixed prize pool, e.g. Kai Cenat $10K, LACY $12.5K) from `cpm`
(`rate_per_1k` + `budget_left`). "Highest pool" is not automatically the best target — weigh model,
budget_left and tags. Each watchlist entry carries `model`/`tags` so the ranker can.

## Campaign per candidate (match_campaign)
`edd.match_campaign(cand, watchlist)` maps a candidate to ONE campaign for the `clip_job` payload's
`campaign` key. Conservative on purpose ("one campaign per post ever" makes a wrong guess worse than
none): match the TITLE first; fall back to the description only when it names exactly one watched
creator; otherwise `None` (multi-creator compilations that mention several map to `None`). Among hits,
prefer `joined:true`, then `pool` over `cpm`, then largest pool. Emits `{streamer, name, url, model, tags}`.
Verify by stubbing `edd.StateStore.add_task` and inspecting the captured payloads — do not write tasks.

## Post-side economics (constrains Didi's copy + scheduling)
The Discover export's top-level `note` carries the operative rules:
- **One campaign per post, ever.** Each post targets exactly one campaign — titles, caption and
  hashtags are built for THAT campaign's streamer + tags, never a generic `#gta6` spray. A
  `match_campaign()` result of `None` (multi-creator compilation) is the correct outcome; do not
  force a campaign onto it.
- **Submit the POSTED clip URL within 30 minutes** of publishing. Hard window on the
  publish→submit chain, so `didi.post_schedule.post_window_minutes` (default 120) must leave room to
  submit inside 30 min of the post firing, or submission must trigger on publish. While posting is
  dry-run nothing publishes, so nothing can be submitted yet.
- **CPM ~ $1/1K views, ~$200 cap, 10% fee.** `pool` pays from a fixed pool; `cpm` pays per-1K
  against `budget_left`. High-volume cheap posts suit cpm; a single big hit suits pool.

## Verification
- Readback: `edd.watchlist` count + the set of `joined` values.
- Parser: run `parse_streamers` over all campaign names; expect clean creator names, no GTA/`$` noise.
- Joined: write a temp `joined` list, confirm gather builds only the joined streamers' queries, then
  restore. Do not leave a test `contentrewards_joined.json` in the vault.
