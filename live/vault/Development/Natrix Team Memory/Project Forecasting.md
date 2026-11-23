# Natrix Project Forecasting v1

## Purpose
Extend the existing Office project planner with transparent estimates of specialist workload, measured task duration, and likely bottlenecks before the user chooses whether to queue the plan.

## Forecast fields
- Specialist work units: one planned specialist stage equals one unit.
- Dependencies: retained from the existing project planner; the forecast does not invent or alter them.
- Timing: per-specialist median and upper-observed duration are calculated from local completed task records only after at least 3 valid completed samples.
- Overall sequential workload: sum of measured stage medians and upper-observed timings. This is a workload estimate, not a calendar deadline.
- Queue pressure: flagged when a planned specialist already has at least 2 pending/processing tasks.
- Failure history: flagged for review when at least 3 recent terminal task records exist and at least 30% failed.
- Similar archived projects and related failure patterns are counted as historical context, not guarantees.

## Evidence rules
Insufficient samples produce no duration estimate. Invalid, zero, negative, or implausibly long task timings are excluded. The queue and memory databases are read-only during forecasting.

## Safety
Forecasting never creates, assigns, retries, resets, or changes tasks. The existing separate confirmation action is required before any plan is queued.
