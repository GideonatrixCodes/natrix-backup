# Credential-gated posting schedule

Posting is its own bot lane (Didi in the clips crew) — the editor/executor never posts. It can only post after the user supplies API keys.

## Secret keys (per platform)

| Platform | Required env vars |
|---|---|
| youtube_shorts | `YOUTUBE_API_KEY`, `YOUTUBE_CHANNEL_ID` |
| tiktok | `TIKTOK_CLIENT_ID`, `TIKTOK_CLIENT_SECRET`, `TIKTOK_CALLBACK_URL` |
| instagram_reels | `INSTAGRAM_ACCESS_TOKEN` |

Scaffold via `config/.env.example` (never committed).

## Unlock check

`has_secrets(platforms)` returns the platforms whose secret set is fully populated. Posting happens only for unlocked platforms; a platform with missing keys stays dry-run and is listed under `platforms_still_gated`.

## Dry-run default

While any key is missing, `didi.post_schedule.dry_run` is true, so posts are not sent - the bot prints the exact `would_post_at` timestamp and which platforms are unlocked vs. gated. (`summerhouse` was the legacy combined editor+poster; its key is not the one to flip.)

## Best-time heuristic

Post inside a configurable window (`post_window_minutes`, default 120) after clip generation. Real "best reach" needs platform analytics (engagement curves, follower timezones); plug those in when available and keep the heuristic as the fallback.