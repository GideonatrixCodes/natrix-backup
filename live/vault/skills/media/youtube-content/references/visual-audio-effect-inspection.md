# Visual/audio effect inspection (frames + sound, not just transcripts)

Use when the user asks "can we do effects like this video" / "what's in this
short" — the answer must come from the actual pixels and waveform, not from
the transcript alone.

## Recipe
1. Metadata + subs without downloading:
   `python -c` with `yt_dlp.YoutubeDL({...,"skip_download":True})` ->
   extract_info(url). Subs may be absent entirely; auto-captions are unreliable
   for SFX naming.
2. Download (shorts are small):
   format `bv*[ext=mp4]+ba[ext=m4a]/b[ext=mp4]/b`; if a height-capped format
   filter errors ("Requested format is not available"), drop the cap.
3. Contact sheet: `-vf fps=1,scale=216:384,tile=6x5` -> one PNG; crop halves
   (crop=W:H:0:0 / 0:H/2) for reliable reading — vision models miscount grid
   rows on dense sheets.
4. Loudness summary: `-af ebur128=peak=true -f null -` (integrated LUFS, LRA,
   true peak) — the reference shorts run hot (-5 to -10 LUFS, peaks >0 dBFS).
5. Per-second RMS profile: spikes >8 dB over median mark crowd/SFX hits.
   Do NOT bucket by the `pts_time` on astats/ametadata prints — those lines
   carry an OFFSET timestamp, so an event at t=1.0 lands in the t=0 bucket and
   reads as the hit ducking itself. Decode PCM instead and measure in Python:
   `ffmpeg -v error -i <file> -f f32le -ac 1 -ar 16000 -` -> read float32
   frames (array module), take max |sample| per 0.1 s window -> dBFS. Same
   numbers, exact boundaries.
6. Cut density: `-vf select='gt(scene,0.35)',showinfo` and count — pacing is a
   feature (reaction shorts range ~6 cuts/min slow-burn to ~1 cut/sec).

## Reading the evidence
- Overlay text wording, caption style/position, zooms, shakes, slow-mo beats,
  PiP placement and counters are VISUAL facts: quote exact strings and
  positions. Cross-check with cut density + RMS spikes (a shake/zoom usually
  lands on an audio hit).
- SFX IDENTITY cannot be recovered from auto-captions or loudness alone.
  Deliver the MECHANISM (named library, timestamp+gain mix) with clearly
  labelled synthesised placeholders, and say plainly that real meme sounds
  need licensed files dropped in — do not invent sound names.
- Compare the candidate's runtime features against what the engine already
  supports BEFORE promising: speed ramps, mutes, colour grades and named SFX
  may already exist; visual effects may be pure string expressions away.
