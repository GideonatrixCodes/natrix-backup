# Shorts Editing Research for Clips Kitty

Research timestamp: 2026-11-24T02:02:00

## Hook Patterns
- action_hook_start_mid_gameplay
- reaction_hook_face_open_mouth
- text_hook_bold_on_frame_one
- question_hook_what_happens_next

## Pacing Patterns
- fast_cuts_every_2_3_seconds
- speed_ramp_increasing_speed
- jump_cut_pause_removal
- micro_zoom_1-2%_push_in
- alternating_gameplay_face

## Caption Styles
- bold_pop-up_captions
- color_coded_keywords
- word_by_word_sync
- short_3_5_word_overlays
- captioned_meme_inserts

## Visual Effects
- reframing_to_9:16
- zoom_in_out
- split_screen_gameplay_face
- meme_stickers
- slow_motion_replay

## Transitions
- whip_pan
- hard_cut
- cross_zoom
- swipe
- fade_out_in

## Sound Design
- vine_boom_on_keywords
- riser_sfx_building_tension
- game_sound_high_music_low
- audio_ducking_music_under_voice
- sfx_sync_to_action

## Voiceover Patterns
- short_immediate_commentary
- no_voiceover_react_only
- post‑event narration
- caption‑driven narration

## Music Patterns
- trending_tiktok_sound_low
- copyright_free_background
- music_dropped_20db_under_game
- no_music_some_clips

## Ending Patterns
- loop_back_to_hook
- abrupt_end_with_call_to_action
- subtitle_prompt_subscribe
- freeze_frame_then_rewind

## Editing Recommendations
- Open on the peak moment (clash, reaction, glitch) within the first 1‑2 seconds; avoid intros or logos.
- Use bold, pop‑up captions that color‑code key words; keep them 3‑5 words max.
- Layer SFX (vine boom, riser) on punchy actions; duck music 20 dB under game audio.
- Maintain fast pacing: a cut every 2‑3 seconds, speed‑ramps for high‑energy sections.
- Reframe vertical 9:16, keep gameplay centered; add a small face‑cam inset if reaction is a hook.
- End with a loop‑ready hook or a call‑to‑action subtitle ("Subscribe for more GTA 6") to encourage replays.

## Evidence Gaps
- Lack of quantified view‑through‑rate data for Instagram Reels equivalents of GTA 6/Kai Cenat clips.
- Limited publicly available frame‑by‑frame edit timing data (cut intervals) from top‑performing shorts.
- No confirmed data on music‑ducking effectiveness vs. no‑music variants for gaming reaction shorts.
- Missing A/B test results on text‑hook placement (top vs. bottom of frame) for retention.
- Few examples of multi‑platform repurposing (YouTube → TikTok → Instagram) with platform‑specific metric comparisons.

## Reference examples
- **Kai Cenat** (YouTube) — https://www.youtube.com/watch?v=iBwXzLZ0x_E
  - fast‑paced vertical edit with clean cuts, captions, hook on first 2 seconds
- **Kaicenat** (TikTok) — https://www.tiktok.com/@kaicenat_gta6_/video/7710903141859904788
  - gameplay clip with reaction overlay, six‑star chase, quick cut to face
- **Kai Cenat** (YouTube Shorts) — https://www.youtube.com/shorts/YXtaCV1_Uug
  - title “GTA 6 is like real life”, hook on reaction face, bold captions
- **Kai Cenat** (YouTube Shorts) — https://www.youtube.com/shorts/LEkUd_u5iUs
  - "GTA 6 IS TOO ADDICING BRO!" with 200K milestone hashtag, fast cut, caption
- **Kai Cenat** (YouTube Shorts) — https://www.youtube.com/shorts/AGIEp1Q69Yg
  - milestone celebration – 22 M subscribers playing GTA 6, reaction shot, captioned subscriber count

## Independent high-performing GTA Shorts cross-check — 24 Nov 2026

This section supplements Edd's first-pass style inventory with a public high-view sample and platform guidance. Treat view counts as snapshots reported by the cited trackers, not guaranteed current totals.

### High-performing GTA examples
- A public research sample of 28 creator Shorts with 500K+ views (collected 2026-11-09) lists a Kai Cenat Live clip at 6.8M views / 11 seconds. Its sample notes say there was no separate on-screen hook, with word captions around the gameplay/reaction seam; first spoken words were "Go right!" This is evidence that the actual reaction and tight captioning can carry a very short clip without a flashy opening effect.
- The same sample lists another Kai Cenat Live short at 1.2M views / 15 seconds, with "MY / MONEY" captions; a raw-stream BONKER clip at 1.186M / 24 seconds; and an RDCworld comedy/skit clip at 5M / 87 seconds. Different formats can win; don't force every highlight into one edit template.
- Current public tracking for Kai's channel reports the 9-second "Kai Cenat Got Humbled On GTA VI" at about 1.3M views, the 11-second "Kai Cenat Finds Out He Got Nerfed On GTA VI" at about 625K, and the 9-second "Kai Cenat's Relationship With Lucia Is Over" at about 857K. These are useful short-form reference formats for this campaign.
- Edd's initial five linked reference examples were reachable, but local yt-dlp verification showed their displayed counts were only 0–182 views at check time. Keep them as examples of format, not proof of virality. The higher-view sample above is the stronger performance benchmark.

### Evidence-based editing direction
1. **Lead with the moment, not a logo or intro.** Start at the reaction, payoff, chaos or surprising line. Add a title hook only when it clarifies the moment; do not cover Kai's face or the key gameplay.
2. **Let original streamer audio lead.** Use Kai's live reaction and game audio as the main sound. Add a restrained music bed only when it improves pace; duck it under speech/game audio. Add a whoosh, hit, riser or meme sound only when it lands on a real action or punchline.
3. **Voiceover is optional, not default.** Kai's reaction can be the narration. Add a short neutral context line only if a viewer cannot understand the clip without stream context. Do not invent dialogue or make a voiceover compete with Kai.
4. **Captions are core.** Keep word-synced subtitles; use selective colour emphasis on key words and a short opening hook/title where it helps. Keep text clear of platform UI zones and don't stack title text over subtitles.
5. **Transitions should be motivated.** Hard cuts and punch-ins are enough for many reaction clips. Use whip/zoom/swipe transitions only for a genuine scene change or beat; avoid effects that obscure the moment.
6. **Use multiple edit recipes.** Test a clean/raw reaction cut, a caption-led punch-in edit, and a lightly sound-designed edit. Compare retention and completion metrics later rather than assuming the busiest edit wins.

### What the current Clips Kitty implementation can do
- Confirmed in the local source modules: keep-range cuts, playback speed changes, fade in/out, volume/mutes, a large opening hook text overlay, and a background music bed with ducking.
- Not confirmed in the current automated path: animated transitions, separately layered sound-effect libraries, or generated voiceover. These should be treated as a future editor enhancement or a separate finishing pass, not as features already enabled.
- Current production settings remain unchanged: Qwen model, vertical 9:16, word-synced captions, local Whisper, YOLOv8 pose tracking, three parallel renders, no outro, no auto-upload.

### Sources
- High-view GTA Shorts sample (28 clips, 500K+ views): https://github.com/R3LAMP4GO/clipping-gta-6/blob/main/research/viral-gta-shorts-data.md
- Kai Cenat short "Got Humbled": https://www.youtube.com/shorts/oOzXeZItxBw
- Kai Cenat channel performance snapshot: https://trari.com/en/c/kaicenatlive/
- TikTok Creative Playbook: https://ads.tiktok.com/business/library/TikTok_SMB_Creative_Playbook_2025.pdf
- YouTube Shorts editing tips: https://support.google.com/youtube/answer/13380879

**Important distinction:** the high-view sample describes what performed, but it does not provide frame-by-frame source footage for every example. The exact SFX, transitions and caption animations on those videos are not all independently verified. Edd's style inventory is a set of candidate techniques; the verified high-view data shows that concise, authentic reaction moments and readable captions can outperform over-editing.
