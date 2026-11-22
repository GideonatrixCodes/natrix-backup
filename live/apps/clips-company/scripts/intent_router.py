#!/usr/bin/env python3
"""
Intent router — watches Hermes state.db for the latest user message,
classifies intent, and dispatches processing tasks into company.db.
Runs as a cron/poll hook; each run is idempotent (one dispatch per message).
"""

import sqlite3, json, time, os
from datetime import datetime

HERMES_STATE = r"C:\Users\GideoNatrix\AppData\Local\hermes\state.db"
COMPANY_DB = r"C:\Users\GideoNatrix\clips-company\data\company.db"

# --- Intent → bot mapping (keyword sets) ---
INTENT_MAP = {
    "thumbnail": {"keywords": ["gta", "gta 5", "gta 6", "thumbnail", "thumb"], "bot": "ed"},
    "reverse_engineer": {"keywords": ["reverse engineer", "disassemble", "rom", "smb", "mario", "level", "game"], "bot": "dexter"},
    "research": {"keywords": ["research", "news", "campaign", "clips"], "bot": "edd"},
    "post": {"keywords": ["post", "upload", "publish", "youtube", "tiktok", "shorts"], "bot": "didi"},
    "security": {"keywords": ["security", "audit", "scan", "friday"], "bot": "friday"},
}

# Persistent idempotency: store last-routed message timestamps per profile
DISPATCH_STATE = r"C:\Users\GideoNatrix\clips-company\data\dispatch_state.json"


def load_dispatch_state():
    try:
        with open(DISPATCH_STATE, "r") as f:
            return json.load(f)
    except Exception:
        return {}


def save_dispatch_state(state):
    try:
        with open(DISPATCH_STATE, "w") as f:
            json.dump(state, f)
    except Exception:
        pass


def get_latest_user_message():
    """Read the most recent user message from Hermes state.db, returns (session_id, content, timestamp)."""
    try:
        conn = sqlite3.connect(HERMES_STATE, timeout=10)
        cur = conn.cursor()
        # Find the latest user message across all sessions; pick the one with highest timestamp
        row = cur.execute(
            "SELECT session_id, content, timestamp FROM messages WHERE role='user' AND content IS NOT NULL AND active=1 "
            "ORDER BY timestamp DESC LIMIT 1"
        ).fetchone()
        conn.close()
        if row:
            return {"session_id": row[0], "content": row[1], "timestamp": row[2]}
    except Exception as e:
        print(f"[router] DB error: {e}")
    return None


def classify_intent(content):
    """Return (intent_key, bot_name) or (None, None)."""
    if not content:
        return None, None
    content_l = content.lower()
    for intent_key, cfg in INTENT_MAP.items():
        for kw in cfg["keywords"]:
            if kw in content_l:
                return intent_key, cfg["bot"]
    return None, None


def route_task(intent_key, bot_name, msg_timestamp):
    """Insert natrix dispatch + target bot processing task into company.db if not already routed."""
    state = load_dispatch_state()
    # Idempotency: skip if this exact message timestamp already routed for this intent
    routed = state.get(intent_key, {}).get("last_timestamp", "")
    if routed and str(routed) == str(msg_timestamp):
        print(f"[router] Already routed intent '{intent_key}' for msg ts={msg_timestamp}; skipping.")
        return

    try:
        conn = sqlite3.connect(COMPANY_DB, timeout=10)
        cur = conn.cursor()

        # 1. Natrix orchestrator dispatches
        cur.execute(
            "INSERT INTO tasks (bot, kind, status, payload, created_at, updated_at) VALUES (?,?,?,?,datetime('now'),datetime('now'))",
            ("natrix", "dispatch", "processing", json.dumps({"to": bot_name, "job": intent_key, "from": "intent_router", "msg_ts": str(msg_timestamp)}))
        )

        # 2. Target bot picks up the job
        cur.execute(
            "INSERT INTO tasks (bot, kind, status, payload, created_at, updated_at) VALUES (?,?,?,?,datetime('now'),datetime('now'))",
            (bot_name, "processing", "processing", json.dumps({"target": intent_key, "by": "natrix", "source_msg": str(msg_timestamp)}))
        )

        conn.commit()
        conn.close()

        # Update idempotency state
        state.setdefault(intent_key, {})["last_timestamp"] = msg_timestamp
        save_dispatch_state(state)

        print(f"[router] Routed '{intent_key}' → bot '{bot_name}' (msg ts={msg_timestamp})")
    except Exception as e:
        print(f"[router] DB error: {e}")


def main():
    print(f"[{datetime.now().isoformat()}] Intent router start")
    msg = get_latest_user_message()
    if not msg:
        print("[router] No user message found in state.db")
        return

    content = msg["content"]
    print(f"[router] Latest user msg (ts={msg['timestamp']}): {content[:120]}...")

    intent_key, bot_name = classify_intent(content)
    if not intent_key:
        print("[router] No matched intent; skipping.")
        return

    route_task(intent_key, bot_name, msg["timestamp"])


if __name__ == "__main__":
    main()