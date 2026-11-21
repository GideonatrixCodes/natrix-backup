# Render pipeline verification (engine/)

## ffmpeg filtergraph strings built in code — traps that unit tests miss
- QUOTE any option value containing commas: `scale=w='iw*(if(lt(t,...),...))':h='...'`.
  Unquoted commas are filter separators; the parse error surfaces as
  "No option name near '...'" far from the cause. Same for crop x/y offsets.
- Expressions using frame variables (`t`, `n`, `pos`) need `eval=frame` on
  scale, else "Expressions with frame variables are not valid in init eval_mode".n- An empty optional effect chain must PASS THE LABEL THROUGH unchanged
  (`return [], in_label`). Renaming the output label with no emitted filter
  dangles the graph: "Filter '...' has output X unconnected".
- Build expression timelines as CONTIGUOUS intervals (hold/ramp/hold/return);
  naive backwards nesting extrapolates across gaps between ramps.
- Prove with a tiny real render (testsrc2 + sine, ~3s) — string bugs only
  appear at runtime; unit tests asserting substrings do not catch them.

## Audio ordering + measurement
- Normalize the VOICE first, THEN mix sound effects: mixing pre-loudnorm makes
  the true-peak limiter duck the entire clip (~9 dB measured after one hit).
- Measure audio events from DECODED PCM (`-f f32le -ac 1 -ar 16000 -`), computing
  per-window RMS/peak in Python. ffmpeg `astats`+`ametadata` prints values
  offset from their `pts_time`, so bucketing by `int(t)` smears an event into
  the neighbouring second (a hit at t=1.0 read as base at t=0).
- Mutes: `silencedetect=noise=-32dB:d=0.4` must find silence in the remapped
  window. SFX: PCM peak in the event window must exceed the quiet bed.
- Keep an eye on `-vsync` (removed in ffmpeg 9; use `-fps_mode`) when
  assembling intermediate encodes.

## Contract/data discipline that prevented silent bugs
- Sanitize times/sizes/colours in the opts cleaner; keep only known keys
  (explicit `null` in RAW opts is data for tri-state rules — the cleaner may
  drop nulls by contract, so read the raw dict for those decisions).
- Name-resolving libraries (sfx) match directory stems ONLY; path-like names
  are a hard error listing what exists.
- Deterministic output naming; cancel checks on entry + between stages; scratch
  cleanup in a finally that never raises (a cleanup exception masks the real
  error).
