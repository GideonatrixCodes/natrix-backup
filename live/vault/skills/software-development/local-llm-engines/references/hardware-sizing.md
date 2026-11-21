# Hardware survey and model sizing

Re-measure before recommending a model; do not trust remembered numbers.

## Survey commands

```
nvidia-smi                                                       # VRAM total/used, util
# RAM + swap from python (execute_code):
#   psutil.virtual_memory(), psutil.swap_memory()
# disk media type — SSD vs 5400 rpm HDD is the decisive fact:
#   powershell: Get-PhysicalDisk | select FriendlyName,MediaType,BusType,Size
#   powershell: Get-CimInstance Win32_PhysicalMemory   # sticks, capacity, speed
df -h                                                             # free space per volume
```

`Get-PhysicalDisk` needs `MSYS2_ARG_CONV_EXCL='*'` from git-bash, and `$_` must be
escaped (`\$_`) or MSYS rewrites it into a path.

## This machine, last surveyed

- CPU: AMD Ryzen 5 3500, 6 cores, AVX2
- RAM: 24 GB — 8 GB + 16 GB DDR4-2667, two slots occupied (room to expand)
- GPU: RTX 3060 12 GB, compute 8.6; the desktop compositor and apps hold ~3-4 GB
- Disk: C: SATA SSD (OS, ~476 GB); D: 1 TB 5400 rpm HDD; E: 500 GB 5400 rpm HDD
- Always-on consumers: Windows + desktop, Hermes, Ollama (NatrixForge), OmniVoice,
  the clips-company bots, Brave.

## Sizing rules

- Budget = free RAM + free VRAM after the OS, compositor and every always-on
  service take their share. A 19 GB model on a 24 GB box with 9-10 GB already
  used does not fit in fast memory no matter how the engine is configured.
- A 5400 rpm HDD sustains roughly 0.1 GB/s. Expert streaming needs multiple GB/s;
  a model that streams from one is a demo, not a tool.
- Prefer engines/models that "run from RAM" over those that "stream experts from
  the disk" on this box.
- When a big model is unavoidably slow, the honest answer is the memory upgrade
  path (free slots, DDR4 speed) with the expected result, plus the smaller-model
  alternative that fits today — not more tweaking of the engine.
- Measure the actual decode rate (streamed completion, output counted over time)
  before telling the user a model is usable.
- Hermes's agent prompt is ~15K tokens and it requires a >= 64K context window,
  so a local model's real footprint is its weights PLUS ~6 GiB of KV cache, and
  every turn re-prefills that prompt. Size against free memory, not total.
