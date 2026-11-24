"""Revenue connectors for Gideonatrix OS. Secrets are Windows-DPAPI protected."""
from __future__ import annotations
import base64, ctypes, datetime as dt, json, os, secrets, sqlite3, threading, time, urllib.parse, urllib.request
from ctypes import wintypes
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DB = ROOT / "analytics.db"
SECRET_FILE = ROOT / "revenue_integrations.dpapi"
REDIRECT = "http://localhost:8768/revenue/oauth"
LOCK = threading.RLock()
OAUTH_STATES = {}
LAST_SYNC = {}

PROVIDERS = {
    "google": {"name": "YouTube", "redirect": REDIRECT + "/google/callback",
               "scopes": ["https://www.googleapis.com/auth/yt-analytics-monetary.readonly",
                          "https://www.googleapis.com/auth/youtube.readonly"]},
    "twitch": {"name": "Twitch", "redirect": REDIRECT + "/twitch/callback",
               "scopes": ["bits:read", "channel:read:subscriptions"]},
}

class DATA_BLOB(ctypes.Structure):
    _fields_ = [("cbData", wintypes.DWORD), ("pbData", ctypes.POINTER(ctypes.c_byte))]

def _blob(data: bytes):
    buf = ctypes.create_string_buffer(data)
    return DATA_BLOB(len(data), ctypes.cast(buf, ctypes.POINTER(ctypes.c_byte))), buf

def _protect(data: bytes) -> bytes:
    src, keep = _blob(data); out = DATA_BLOB()
    if not ctypes.windll.crypt32.CryptProtectData(ctypes.byref(src), "Gideonatrix Revenue", None, None, None, 0, ctypes.byref(out)):
        raise OSError("Windows could not protect the integration credentials.")
    try:
        return ctypes.string_at(out.pbData, out.cbData)
    finally:
        ctypes.windll.kernel32.LocalFree(out.pbData)

def _unprotect(data: bytes) -> bytes:
    src, keep = _blob(data); out = DATA_BLOB()
    if not ctypes.windll.crypt32.CryptUnprotectData(ctypes.byref(src), None, None, None, None, 0, ctypes.byref(out)):
        raise OSError("Could not decrypt saved integration credentials on this Windows account.")
    try:
        return ctypes.string_at(out.pbData, out.cbData)
    finally:
        ctypes.windll.kernel32.LocalFree(out.pbData)

def _load():
    if not SECRET_FILE.exists():
        return {}
    return json.loads(_unprotect(SECRET_FILE.read_bytes()).decode("utf-8"))

def _save(data):
    SECRET_FILE.write_bytes(_protect(json.dumps(data).encode("utf-8")))

def _db():
    c = sqlite3.connect(DB, timeout=15)
    c.row_factory = sqlite3.Row
    c.execute("""CREATE TABLE IF NOT EXISTS revenue_sync (
        provider TEXT PRIMARY KEY, connected INTEGER DEFAULT 0, account TEXT,
        last_sync TEXT, status TEXT, detail TEXT)""")
    c.execute("""CREATE TABLE IF NOT EXISTS revenue_import_keys (
        provider TEXT NOT NULL, external_key TEXT NOT NULL,
        PRIMARY KEY(provider, external_key))""")
    c.commit()
    return c

def _http(url, data=None, headers=None, method=None):
    raw = None if data is None else (urllib.parse.urlencode(data).encode() if isinstance(data, dict) else data)
    req = urllib.request.Request(url, data=raw, headers=headers or {}, method=method)
    with urllib.request.urlopen(req, timeout=25) as res:
        return json.loads(res.read().decode("utf-8"))

def _provider_cfg(provider):
    return _load().get(provider, {})

def save_credentials(provider, client_id, client_secret):
    if provider not in PROVIDERS:
        return {"ok": False, "error": "This provider does not use OAuth credentials."}
    if not client_id.strip() or not client_secret.strip():
        return {"ok": False, "error": "Both Client ID and Client Secret are required."}
    all_cfg = _load()
    old = all_cfg.get(provider, {})
    old.update({"client_id": client_id.strip(), "client_secret": client_secret.strip()})
    all_cfg[provider] = old
    _save(all_cfg)
    return {"ok": True}

def connect_url(provider):
    if provider not in PROVIDERS:
        raise ValueError("Unsupported provider.")
    cfg = _provider_cfg(provider)
    if not cfg.get("client_id") or not cfg.get("client_secret"):
        raise ValueError("Save the app Client ID and Client Secret first.")
    state = secrets.token_urlsafe(32)
    with LOCK:
        OAUTH_STATES[state] = (provider, time.time())
    p = PROVIDERS[provider]
    if provider == "google":
        params = {"client_id": cfg["client_id"], "redirect_uri": p["redirect"], "response_type": "code",
                  "scope": " ".join(p["scopes"]), "access_type": "offline", "prompt": "consent",
                  "include_granted_scopes": "true", "state": state}
        url = "https://accounts.google.com/o/oauth2/v2/auth?" + urllib.parse.urlencode(params)
    else:
        params = {"client_id": cfg["client_id"], "redirect_uri": p["redirect"], "response_type": "code",
                  "scope": " ".join(p["scopes"]), "state": state}
        url = "https://id.twitch.tv/oauth2/authorize?" + urllib.parse.urlencode(params)
    return url

def oauth_callback(provider, query):
    err = query.get("error", [""])[0]
    if err:
        raise ValueError("Authorization was not granted: " + err)
    state = query.get("state", [""])[0]
    code = query.get("code", [""])[0]
    with LOCK:
        saved = OAUTH_STATES.pop(state, None)
    if not saved or saved[0] != provider or time.time() - saved[1] > 600:
        raise ValueError("This connection request expired. Please try Connect again.")
    if not code:
        raise ValueError("The platform did not return an authorization code.")
    cfg = _provider_cfg(provider); p = PROVIDERS[provider]
    if provider == "google":
        token = _http("https://oauth2.googleapis.com/token", {
            "code": code, "client_id": cfg["client_id"], "client_secret": cfg["client_secret"],
            "redirect_uri": p["redirect"], "grant_type": "authorization_code"})
    else:
        token = _http("https://id.twitch.tv/oauth2/token", {
            "code": code, "client_id": cfg["client_id"], "client_secret": cfg["client_secret"],
            "redirect_uri": p["redirect"], "grant_type": "authorization_code"})
    if not token.get("access_token"):
        raise ValueError("The platform did not return an access token.")
    token["expires_at"] = int(time.time()) + int(token.get("expires_in", 3600))
    token.setdefault("refresh_token", cfg.get("token", {}).get("refresh_token"))
    cfg.update({"token": token, "connected_at": dt.datetime.now().isoformat(timespec="seconds")})
    all_cfg = _load(); all_cfg[provider] = cfg; _save(all_cfg)
    if provider == "twitch":
        user = _twitch_user(cfg["token"]["access_token"], cfg["client_id"])
        cfg["account"] = user.get("login") or user.get("display_name")
        all_cfg[provider] = cfg; _save(all_cfg)
    return cfg.get("account") or "Google account authorized"

def _token(provider):
    all_cfg = _load(); cfg = all_cfg.get(provider, {}); token = cfg.get("token") or {}
    if not token:
        raise ValueError("Connect " + PROVIDERS[provider]["name"] + " first.")
    if int(token.get("expires_at", 0)) > int(time.time()) + 120:
        return token["access_token"], cfg
    if not token.get("refresh_token"):
        raise ValueError("The saved authorization expired. Reconnect " + PROVIDERS[provider]["name"] + ".")
    if provider == "google":
        refreshed = _http("https://oauth2.googleapis.com/token", {
            "client_id": cfg["client_id"], "client_secret": cfg["client_secret"],
            "refresh_token": token["refresh_token"], "grant_type": "refresh_token"})
    else:
        refreshed = _http("https://id.twitch.tv/oauth2/token", {
            "client_id": cfg["client_id"], "client_secret": cfg["client_secret"],
            "refresh_token": token["refresh_token"], "grant_type": "refresh_token"})
    refreshed["refresh_token"] = refreshed.get("refresh_token") or token.get("refresh_token")
    refreshed["expires_at"] = int(time.time()) + int(refreshed.get("expires_in", 3600))
    cfg["token"] = refreshed; all_cfg[provider] = cfg; _save(all_cfg)
    return refreshed["access_token"], cfg

def _record(provider, key, amount, date, note, status="estimated"):
    c = _db()
    c.execute("""CREATE TABLE IF NOT EXISTS revenue_import_map (
                 provider TEXT, external_key TEXT, revenue_id INTEGER,
                 PRIMARY KEY(provider,external_key))""")
    found = c.execute("SELECT revenue_id FROM revenue_import_map WHERE provider=? AND external_key=?",
                      (provider, key)).fetchone()
    if found:
        c.execute("UPDATE revenue SET amount_usd=?,date=?,note=?,status=?,ts=? WHERE id=?",
                  (round(float(amount), 4), date, note, status,
                   dt.datetime.now().isoformat(timespec="seconds"), found["revenue_id"]))
    else:
        cur = c.execute("INSERT INTO revenue(platform,amount_usd,date,source,note,status,ts) VALUES(?,?,?,?,?,?,?)",
                        ({"google":"YouTube","twitch":"Twitch","kick":"Kick","contentrewards":"ContentRewards"}.get(provider, provider.title()),
                         round(float(amount), 4), date, "Official API sync" if status=="estimated" else "Imported statement",
                         note, status, dt.datetime.now().isoformat(timespec="seconds")))
        c.execute("INSERT INTO revenue_import_map VALUES(?,?,?)", (provider,key,cur.lastrowid))
    c.commit(); c.close()

def _sync_status(provider, connected, account="", status="ok", detail=""):
    c = _db()
    c.execute("INSERT OR REPLACE INTO revenue_sync(provider,connected,account,last_sync,status,detail) VALUES(?,?,?,?,?,?)",
              (provider, int(bool(connected)), account, dt.datetime.now().isoformat(timespec="seconds"), status, detail[:500]))
    c.commit(); c.close()

def _google_sync():
    access, cfg = _token("google")
    headers = {"Authorization": "Bearer " + access}
    # The OAuth grant belongs to the signed-in YouTube channel owner.
    ch = _http("https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true",
               headers=headers)
    items = ch.get("items") or []
    if not items:
        raise ValueError("No YouTube channel was found on the authorized Google account.")
    channel = items[0]["snippet"]["title"]
    end = (dt.date.today() - dt.timedelta(days=2))
    start = dt.date(end.year, 1, 1)
    q = urllib.parse.urlencode({"ids":"channel==MINE","startDate":start.isoformat(),"endDate":end.isoformat(),
                                "metrics":"estimatedRevenue",
                                "dimensions":"day","sort":"day","currency":"USD"})
    report = _http("https://youtubeanalytics.googleapis.com/v2/reports?" + q, headers=headers)
    headers_row = report.get("columnHeaders", [])
    rows = report.get("rows", [])
    if not rows:
        _sync_status("google", True, channel, "ok", "Connected; no monetary rows returned for this period.")
        return {"provider":"YouTube","rows":0,"channel":channel,"note":"Connected; no monetary data returned for the selected period."}
    # estimatedRevenue is the creator-facing estimated revenue metric; avoid adding its component metrics.
    idx = next((i for i,h in enumerate(headers_row) if h.get("name") == "estimatedRevenue"), 1)
    for row in rows:
        day = str(row[0]); _record("google", "youtube:"+day, float(row[idx] or 0), day,
                                  "YouTube Analytics estimated revenue · " + channel, "estimated")
    _sync_status("google", True, channel, "ok", "Estimated revenue synced through " + end.isoformat())
    return {"provider":"YouTube","rows":len(rows),"channel":channel,"through":end.isoformat()}

def _twitch_user(access, client_id):
    data = _http("https://api.twitch.tv/helix/users", headers={"Authorization":"Bearer "+access,"Client-Id":client_id})
    return (data.get("data") or [{}])[0]

def _twitch_sync():
    access, cfg = _token("twitch"); client_id = cfg["client_id"]
    headers = {"Authorization":"Bearer "+access,"Client-Id":client_id}
    user = _twitch_user(access, client_id); uid = user.get("id")
    if not uid: raise ValueError("Twitch did not return the authorized broadcaster.")
    now = dt.date.today(); first = now.replace(day=1)
    q = urllib.parse.urlencode({"broadcaster_id":uid,"period":"month","started_at":first.isoformat()+"T00:00:00Z","count":100})
    bits = _http("https://api.twitch.tv/helix/bits/leaderboard?"+q, headers=headers)
    leaderboard_bits = sum(int(x.get("score",0)) for x in bits.get("data",[]))
    # Twitch returns a capped leaderboard, not a full channel revenue statement.
    _record("twitch", "twitch-bits-top100:"+first.isoformat(), leaderboard_bits*0.01, first.isoformat(),
            "Top-100 Bits leaderboard only ("+str(leaderboard_bits)+" Bits × $0.01); may omit other cheers and is not a payout.", "estimated")
    subs_q = urllib.parse.urlencode({"broadcaster_id":uid,"first":1})
    subs = _http("https://api.twitch.tv/helix/subscriptions?"+subs_q, headers=headers)
    _sync_status("twitch", True, user.get("display_name") or user.get("login"), "ok",
                 str(leaderboard_bits)+" Bits in top-100 leaderboard; "+str(subs.get("total",0))+" active subscriptions (subscription payout not exposed).")
    return {"provider":"Twitch","leaderboard_bits":leaderboard_bits,"bits_gross_usd_top100":round(leaderboard_bits*.01,2),
            "active_subscriptions":subs.get("total",0),"note":"Subscription counts are shown separately; actual subscription payout is not exposed by this endpoint."}

def sync_provider(provider):
    try:
        if provider == "google": result = _google_sync()
        elif provider == "twitch": result = _twitch_sync()
        elif provider == "kick":
            raise ValueError("Kick's public API does not expose creator payout/revenue statements. Import a Kick earnings CSV to record verified amounts.")
        else: raise ValueError("Unsupported provider.")
        return {"ok":True,**result}
    except Exception as e:
        _sync_status(provider, bool(_provider_cfg(provider).get("token")), "", "error", str(e))
        return {"ok":False,"provider":provider,"error":str(e)[:350]}

def sync_all():
    return [sync_provider(p) for p in ("google","twitch") if _provider_cfg(p).get("token")]

def status():
    c = _db()
    rows = {r["provider"]:dict(r) for r in c.execute("SELECT * FROM revenue_sync")}
    c.close()
    cfg = _load()
    out = {}
    for p in ("google","twitch","kick"):
        saved = cfg.get(p,{})
        r = rows.get(p,{})
        out[p] = {"name":{"google":"YouTube","twitch":"Twitch","kick":"Kick"}[p],
                  "connected":bool(saved.get("token")),"credentials_saved":bool(saved.get("client_id") and saved.get("client_secret")),
                  "account":saved.get("account") or r.get("account"),"last_sync":r.get("last_sync"),
                  "status":r.get("status") or ("connected" if saved.get("token") else "not_connected"),
                  "detail":r.get("detail") or ("Official API does not expose payout totals; CSV import supported." if p=="kick" else "")}
    return out

def save_provider_credentials(provider, client_id, client_secret):
    return save_credentials(provider, client_id, client_secret)

def import_statement(provider, csv_text, fx_rate=None):
    import csv, io, hashlib
    if provider not in ("twitch","kick","youtube","contentrewards"):
        raise ValueError("Unsupported statement source.")
    reader = csv.DictReader(io.StringIO(csv_text.lstrip("\ufeff")))
    if not reader.fieldnames:
        raise ValueError("CSV has no header row.")
    fields = {str(x).strip().lower():x for x in reader.fieldnames if x}
    date_col = next((v for k,v in fields.items() if k in ("date","payout date","transaction date","created at","period start","paid at") or "date" in k),None)
    amount_col = next((v for k,v in fields.items() if k in ("amount","net amount","total","earnings","payout","net","amount usd","gross amount") or "amount" in k or "earning" in k),None)
    if not date_col or not amount_col:
        raise ValueError("CSV needs recognizable Date and Amount columns. Expected headers such as date, amount, currency, status, note.")
    id_col = next((v for k,v in fields.items() if k in ("transaction id","payout id","transfer id","reference","id")),None)
    currency_col = next((v for k,v in fields.items() if k in ("currency","currency code")),None)
    note_col = next((v for k,v in fields.items() if k in ("description","note","type","details")),None)
    status_col = fields.get("status")
    count = 0
    for n,row in enumerate(reader,1):
        raw_date = (row.get(date_col) or "").strip()
        raw_amt = (row.get(amount_col) or "").strip()
        negative = raw_amt.startswith("(") and raw_amt.endswith(")")
        cleaned = raw_amt.replace("$","").replace("R","").replace("USD","").replace("ZAR","").replace(",","").replace("(","").replace(")","").strip()
        try:
            amount = float(cleaned)
            if negative: amount = -abs(amount)
        except Exception:
            continue
        day = None
        for fmt in ("%Y-%m-%d","%Y/%m/%d","%m/%d/%Y","%d/%m/%Y","%b %d, %Y","%B %d, %Y"):
            try:
                day = dt.datetime.strptime(raw_date[:25],fmt).date().isoformat()
                break
            except Exception:
                pass
        if not day:
            try: day = dt.datetime.fromisoformat(raw_date.replace("Z","+00:00")).date().isoformat()
            except Exception: raise ValueError("Could not read payout date: "+raw_date[:40])
        cur = (row.get(currency_col) if currency_col else "USD") or "USD"
        cur = str(cur).strip().upper()
        if cur == "ZAR":
            if not fx_rate or float(fx_rate) <= 0:
                raise ValueError("A valid current ZAR-per-USD rate is required to convert this statement.")
            amount_usd = amount / float(fx_rate)
            fx_note = " Imported ZAR amount converted at R"+str(fx_rate)+"/USD."
        elif cur in ("USD","US$","$"):
            amount_usd = amount
            fx_note = ""
        else:
            raise ValueError("Unsupported statement currency: "+cur+". Export in USD or ZAR.")
        txid = (row.get(id_col) or "").strip() if id_col else ""
        key_seed = txid or (str(n)+"|"+day+"|"+str(amount)+"|"+str(row.get(note_col,"") if note_col else ""))
        key = "csv:"+provider+":"+hashlib.sha256(key_seed.encode("utf-8")).hexdigest()[:24]
        raw_status = (row.get(status_col) or "").lower() if status_col else ""
        status = "pending" if "pending" in raw_status or "processing" in raw_status else "paid"
        note = (str(row.get(note_col) or "Creator payout statement") if note_col else "Creator payout statement")+fx_note
        _record({"youtube":"google"}.get(provider,provider),key,amount_usd,day,note,status)
        count += 1
    return {"ok":True,"imported":count,"provider":provider}

_SCHEDULER_STARTED = False

def start_scheduler():
    global _SCHEDULER_STARTED
    if _SCHEDULER_STARTED:
        return
    _SCHEDULER_STARTED = True
    def worker():
        time.sleep(25)
        while True:
            try:
                if any(_provider_cfg(p).get("token") for p in ("google", "twitch")):
                    sync_all()
            except Exception:
                pass
            time.sleep(6 * 60 * 60)
    threading.Thread(target=worker, name="revenue-auto-sync", daemon=True).start()
