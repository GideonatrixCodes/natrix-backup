# Gateway API server — drive the agent from your own app

Use when a custom dashboard/app needs real agent chat (persona, memory, tools),
not just a model completion. The `api_server` platform exposes the full agent
over HTTP; `hermes proxy` is only a model proxy and `hermes dashboard` is a
separate UI — neither gives your app agent sessions.

## Enable (verified sequence)
1. `hermes config set platforms.api_server.enabled true` (never hand-edit config.yaml).
2. Generate a key into `$HERMES_HOME/.env` as `API_SERVER_KEY=<random>` — append
   via script without echoing the value. The adapter's own listener REFUSES to
   start without a key (`connect()` guard); default address 127.0.0.1:8642
   (`platforms.api_server.host/port` override).
3. Restart the gateway (see gating below), then verify the port listens and
   `POST /api/sessions` returns 201.

## Restart gating — the chicken-and-egg
`hermes gateway restart` REFUSES while any live session turn exists (it lists
them). You cannot restart from inside your own running turn. Correct order:
finish ALL config + client wiring first, then schedule the restart to fire
after your turn ends:
```
terminal(command="sleep 20; hermes gateway restart --yes > <log> 2>&1; ...verify port...", background=true)
```
Tell the user the chat will blip; get explicit approval before `--yes` (it
interrupts live sessions). After the restart, verify the new listener PID/port
and test one real chat before claiming success. Do NOT try to detach-spawn the
restart via Python Popen on Windows — WindowsApps executables hit WinError 5
(see windows-quirks.md); terminal background is the reliable path.

## Endpoints + response shapes (Bearer API_SERVER_KEY)
- `POST /api/sessions` body `{"title": ...}` → 201 `{"object":"hermes.session","session":{"id":...}}`
- `POST /api/sessions/{id}/chat` body `{"message": "..."}` → reply at
  `response.message.content` (agent run; can take minutes — client timeout ≥240s).
  Streaming variant: `/chat/stream` (SSE).
- `GET /api/sessions` (list, has title/started_at), `GET /api/sessions/{id}/messages`
  (content may be a list of `{type:text,text}` parts — join them).
- `PATCH /api/sessions/{id}` accepts ONLY title/end_reason/pinned/archived/hidden/unread.
- `DELETE /api/sessions/{id}` (409 if a turn is actively writing).
- Also OpenAI-style `/v1/chat/completions`, `/v1/runs` (+approval/steer/stop).

## Client architecture rule
Proxy through YOUR app's backend: it reads API_SERVER_KEY from .env and forwards
to 127.0.0.1:8642; the browser only talks to your backend. Never embed the key
in frontend JS. For voice, chain the reply text to the local TTS server and play
the returned WAV in the browser; drive UI state (thinking/speaking/idle) from the
request lifecycle, not a timer.
