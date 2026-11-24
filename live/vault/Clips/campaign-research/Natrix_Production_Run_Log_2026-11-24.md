# Natrix Clips Production — 24 November 2026

## Current pilot
- Target: Kai Cenat - $10,000 GTA 6 Pool Campaign
- Official campaign page: https://contentrewards.com/c/campaigns/1d2bcb00-c904-415f-aa82-f95b96baad86
- Official page checked 24 Nov: accepting clips; $10,000 pool split by views; TikTok, YouTube Shorts, Instagram Reels and X shown as supported destinations.
- Campaign rules visible before joining: source Kai Cenat's GTA 6 marathon; Kai playing GTA 6 must be the main focus; caption must include #KaiCenat.
- Three reference files remain locked until account joins. Account membership is unknown because contentrewards_joined.json is absent. Draft production is allowed; do not publish or submit until joined status and reference materials are verified.

## Edd -> Eddy queue
- Edd pilot task 7824: Kai Cenat Day 1 VOD, https://www.youtube.com/watch?v=VZqAPdUvqnQ
- Campaign match: Kai Cenat pool campaign
- Eddy submitted Clips Studio engine job 31 to the native Clips Studio data directory.
- Job 31 was running at 01:11 local; download file was growing in Clips/full vods (about 6.0 GB partial at last check).
- Edd second source task 7831: Kai Cenat Day 2 VOD, https://www.youtube.com/watch?v=yX4DH_msPkI. Pending Eddy dispatch at last check.
- Didi remains dry-run. No post or campaign submission has been made.
- First deliverable target remains three real playable draft clips with verified files, not agent status claims.

## Repairs made
1. Four old VOD rows (yajWWBhV-W8, bRMUl0RmhKY, mlguGHEeVO0, 6VFdONbSFyg) had status awaiting_post, clip_count 0, no engine job, no VOD file, no rendered MP4 and no Didi post_job. They were preserved as orphaned_missing_artifacts rather than deleted or falsely marked posted.
2. Before that repair, company.db was backed up to company.db.pre_kai_pilot_gate_reconcile_20261124.bak.
3. The first job submission used the source-checkout DB by mistake. It was cancelled before processing; the old task was marked failed and the orphan poll task cancelled. No production artifact was created from that attempt.
4. Clips Kitty watchdog was started with CLIPS_STUDIO_DATA_DIR pinned to the real native library. The corrected engine now reports job logs under AppData/Local/Clips Studio/data/logs.
5. Natrix daemon is running with a 60-second dispatch interval. A Natrix watchdog was added and started; Startup/NatrixOffice.vbs launches it hidden at logon.

## Research reliability
- Hermes web_search is unavailable in the standalone Edd process (HAVE_HERMES=False).
- Edd now falls back to yt-dlp public YouTube search for GTA 6 VOD discovery. Research does not download videos; Eddy remains the only bot submitting VODs to Clips Studio.
- Edd is configured campaign_only=true, max_handoffs_per_run=2, and de-duplicates same creator/title re-uploads. Generic unassigned GTA 6 videos are not sent to Eddy.
- The saved ContentRewards export still lists 20 campaigns / 18 GTA 6 campaigns. It is older than today's official Discover page; the Kai campaign was individually verified as accepting clips.

## Safety and next checks
- Keep publishing disabled and Didi dry-run.
- Check job 31 until download, analysis and render complete.
- Verify the actual MP4s are archived under the Second Brain Clips folder before accepting Didi's metadata handoff.
- Confirm account has joined the Kai campaign and unlock the three reference files before any submission.
- Keep every post assigned to one campaign only. If published later, submit the post URL within 30 minutes.

## Additional verification — 01:13 local
- Job 31 is still downloading in the native library; the partial VOD had grown to about 6.5 GB. No clip artifacts exist yet.
- Job 32 (Kai Cenat Day 2, same pool campaign) is queued behind job 31.
- Local Clips Studio model test passed: Ollama qwen:latest returned CLIPS_MODEL_READY.
- Didi text-generation preflight passed through Hermes gateway using nvidia/nemotron-3.5-lightning-30b-a3b; it returned DIDI_READY.
- Windows Sleep after is set to Never on AC and battery, so the PC will not sleep during the run.
- Natrix heartbeat is updating; Natrix daemon and its watchdog are running. Startup/NatrixOffice.vbs is installed for future logons.
- Edd's yt-dlp fallback passed a targeted search test; the duplicate Kai Cenat Day 1 re-upload was filtered by title/channel signature, and Day 2 was identified as a separate source.

## Queue confirmation — 01:13 local
- Native Clips Studio engine: job 31 running; job 32 queued behind it; queue is unpaused.
- Job 31 download partial: approximately 7.8 GB at last check.
- Eddy tasks 7824 and 7831 completed their submission handoffs; poll tasks 7826 and 7834 are pending for engine completion checks.
- Natrix heartbeat is current (01:13:26). No clip files are being claimed as complete yet.


## User-confirmed campaign membership and editor review — 24 Nov 2026
- User confirmed they have joined the Kai Cenat campaign in their Brave browser. Local Edd campaign membership tracker was created at `Clips/contentrewards_joined.json` with the exact campaign name: `Kai Cenat - $10,000 GTA 6 Pool Campaign`. This lets Edd's watchlist classify the campaign as joined. The browser's locked reference files have not yet been retrieved or reviewed in this session.
- Live Clips Kitty `/settings` endpoint and `clips-company/config/clipskitty-serve.yaml` agree: model `qwen:latest`; min score 45; duration 10–60s; vertical 9:16 enabled; word-synced captions enabled; local Whisper auto; YOLOv8 pose tracking; automatic encoder; 3 parallel renders; outro disabled; auto-upload false; translation model empty; content language auto; privacy public (only applies if publishing is later enabled).
- Reviewed the editor's implementation modules: existing edit primitives include cuts/keep-ranges, speed changes, fades, master volume/mutes, a top-of-video hook overlay, and an optional background music bed with ducking. No evidence yet that the current automated pipeline applies animated transitions, layered sound effects, or AI voiceover. Do not assume those are active.
- Edd's trend research was extended to investigate gaming/streamer Shorts editing patterns: opening hooks, pacing, punch-ins, speed ramps, reframing, meme overlays, transitions, SFX placement, music ducking, voiceovers, captions, title text, endings/loops and real reference examples. The research output is intended to save to `Clips/Shorts_Editing_Research.md` and the GTA 6 trend note.
- Edd task #7897 (`trend_research`) was queued and dispatched. At last check it remained processing; no research result is claimed yet.
- Kai Cenat Day 1 VOD file `VZqAPdUvqnQ.mp4` is now present at approximately 20.3 GB, so the download has completed. Clips Kitty engine job #31 still reports running; job #32 (Day 2) remains queued. No rendered clip deliverables have been verified yet.
- No Clips Kitty settings were changed, no automatic uploads enabled, and no ContentRewards posts/submissions made.
