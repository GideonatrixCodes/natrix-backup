# Recovering deleted rows from a SQLite file (undelete)

## When
A DELETE committed but no VACUUM ran. The row bytes stay in the file's free pages and the file size barely changes — that is the window. Act before any VACUUM, and always work on a COPY of the DB, never the live file.

## Rules (each one cost real debugging time)
- Page size: big-endian uint16 at offset 16; a value of 1 means 65536.
- Leaf table pages have type byte `0x0D`. After a DELETE, SQLite ZEROES the page's cell-count field but leaves the cell-pointer array and the cell content — walk the pointer array by hand (2-byte big-endian offsets in a plausible range) instead of trusting `ncells`.
- Cell layout: `payload_len` varint, `rowid` varint, then the record.
- The record header length INCLUDES its own varint byte: the serial-type array ends at `j + hlen - 1`. Getting this off by one makes every record look malformed (a carve that returns 0 rows).
- `INTEGER PRIMARY KEY` is stored as NULL in the record — the real id is the CELL's rowid, not the parsed first column. Requiring the parsed id to be an int silently drops every row.
- Columns larger than `maxLocal` (`usable - 35`) spill to overflow pages; local size is `minLocal + (size - minLocal) % (usable - 4)` with `minLocal = ((usable - 12) * 32 // 255) - 23`. Using the raw serial size misreads every column after the first big one.
- Validate before trusting a carve: bot in the roster, status in {pending, processing, done, failed}, `created_at`/`updated_at` match `YYYY-MM-DD HH:MM:SS`; dedupe by rowid.
- Expect ~98% recovery: pages reused by writes after the delete are gone. Compare max rowid against the pre-incident row count to gauge the gap.
- Restore with `INSERT OR IGNORE` and explicit ids (AUTOINCREMENT keeps its sequence), then re-read per-bot counts.

## Script
`scripts/carve_tasks.py <db-path> <out.json> [bot,bot,...]` — copies the DB, carves, validates, writes JSON rows. Ask the user before applying a restore: a wipe may have been intentional.
