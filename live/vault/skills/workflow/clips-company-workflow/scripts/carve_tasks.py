#!/usr/bin/env python3
"""Carve deleted rows out of a SQLite DB file's free pages (no VACUUM yet).

Usage: python carve_tasks.py <db-path> <out.json> [bot,bot,...]

A committed DELETE leaves row bytes in the file's free pages until VACUUM.
SQLite zeroes a leaf page's cell COUNT on delete, so the leftover cell-pointer
array must be walked by hand. Two traps dominate:
  * the record header length INCLUDES its own varint byte (end = j + hlen - 1)
  * INTEGER PRIMARY KEY is stored as NULL -> the real id is the cell rowid
Expect ~98% recovery; pages reused after the delete are unrecoverable.
"""
import collections, json, re, shutil, struct, sys, os

DB = sys.argv[1] if len(sys.argv) > 1 else r"C:\Users\GideoNatrix\clips-company\data\company.db"
OUT = sys.argv[2] if len(sys.argv) > 2 else "tasks_restore.json"
BOTS = set((sys.argv[3].split(",") if len(sys.argv) > 3 else
            "edd,eddy,didi,dexter,ed,friday,natrix").split(","))
STATUSES = {"pending", "processing", "done", "failed"}
TS = re.compile(r"^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$")

work = OUT + ".db"
shutil.copy(DB, work)
data = open(work, "rb").read()
ps = struct.unpack(">H", data[16:18])[0]
if ps == 1:
    ps = 65536
usable = ps  # set to ps - reserved if the file header byte 20 is non-zero
npages = len(data) // ps
minLocal = ((usable - 12) * 32 // 255) - 23
maxLocal = usable - 35


def varint(buf, i):
    v = 0
    for k in range(9):
        b = buf[i + k]
        if k == 8:
            return (v << 8) | b, i + 9
        v = (v << 7) | (b & 0x7F)
        if not (b & 0x80):
            return v, i + k + 1
    return v, i + 9


def serial_size(t):
    if t in (0, 8, 9):
        return 0
    if 1 <= t <= 6:
        return {1: 1, 2: 2, 3: 3, 4: 4, 5: 6, 6: 8}[t]
    if t == 7:
        return 8
    if t >= 12:
        return (t - 12) // 2 if t % 2 == 0 else (t - 13) // 2
    return None


def local_size(sz):
    if sz <= maxLocal:
        return sz
    loc = minLocal + (sz - minLocal) % (usable - 4)
    return minLocal if loc > maxLocal else loc


def parse_record(buf, i):
    hlen, j = varint(buf, i)
    if hlen <= 0 or hlen > 900:
        return None
    types = []
    end = j + hlen - 1  # header length includes its own varint byte
    while j < end:
        t, j = varint(buf, j)
        types.append(t)
    if len(types) != 9:
        return None
    vals = []
    for t in types:
        sz = serial_size(t)
        if sz is None:
            return None
        loc = local_size(sz)
        chunk = buf[j:j + loc]
        if len(chunk) < loc:
            return None
        if t == 0:
            vals.append(None)
        elif 1 <= t <= 6:
            vals.append(int.from_bytes(chunk, "big", signed=True))
        elif t == 7:
            vals.append(struct.unpack(">d", chunk)[0])
        elif t == 8:
            vals.append(0)
        elif t == 9:
            vals.append(1)
        elif t >= 12 and t % 2 == 0:
            vals.append(chunk)
        else:
            vals.append(chunk.decode("utf-8", "replace"))
        j += loc
    return vals


rows = {}
for p in range(1, npages + 1):
    page = data[(p - 1) * ps:p * ps]
    if page[0] != 0x0D:
        continue
    hdr = 8 if p != 1 else 108  # page 1 carries the 100-byte file header
    for cp in range(hdr, ps - 1, 2):
        ptr = struct.unpack(">H", page[cp:cp + 2])[0]
        if ptr < 64 or ptr > ps - 64:
            continue
        try:
            plen, i = varint(page, ptr)
            if plen <= 0 or plen > ps:
                continue
            rowid, i = varint(page, i)
            vals = parse_record(page, i)
        except Exception:
            continue
        if not vals:
            continue
        _id, bot, kind, payload, status, ca, ua, result, err = vals
        if not isinstance(bot, str) or bot.lower() not in BOTS:
            continue
        if not isinstance(kind, str) or not kind or len(kind) > 60:
            continue
        if not isinstance(status, str) or status not in STATUSES:
            continue
        if not isinstance(ca, str) or not TS.match(ca):
            continue
        if not isinstance(ua, str) or not TS.match(ua):
            continue
        if not (isinstance(payload, str) and len(payload) < 20000):
            continue
        if result is not None and not isinstance(result, str):
            continue
        if err is not None and not isinstance(err, str):
            continue
        if rowid not in rows:
            rows[rowid] = [rowid, bot.lower(), kind, payload, status, ca, ua, result, err]

clean = list(rows.values())
print("carved rows:", len(clean))
print("by bot:", dict(collections.Counter(r[1] for r in clean)))
print("by status:", dict(collections.Counter(r[4] for r in clean)))
if clean:
    print("rowid range:", min(rows), "-", max(rows))
json.dump(clean, open(OUT, "w", encoding="utf-8"))
print("restore file:", OUT, os.path.getsize(OUT), "bytes")
