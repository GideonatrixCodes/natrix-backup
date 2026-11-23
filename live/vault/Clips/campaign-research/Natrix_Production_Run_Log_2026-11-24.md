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
