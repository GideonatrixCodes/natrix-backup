"""Jimmy — the artist (thumbnails / images / art).

Takes an art brief from Ed, crafts a detailed generation prompt + creative direction
via the gateway LLM, and saves it to the vault Art folder. Raster/3D generation is
credential-gated (image API / Meshy key); until then Jimmy delivers the prompt +
direction and reports exactly what is gated. Never claims an image it did not render.
"""
from __future__ import annotations
import argparse, json, os, sys
from datetime import datetime
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from core.config import load_config
from core.state import StateStore
from core.gateway import gateway_chat

ART_DIR = Path("D:/mysecondbrain_gideonatrix/mysecondbrain/Art")

def run_art(payload, store, task_id):
    kind = payload.get("type","thumbnail"); brief = payload.get("brief",""); name = payload.get("name") or kind
    prompt = ("You are Jimmy, a thumbnail / concept artist for a gaming reaction channel (GTA 6, Kai Cenat, "
              "IShowSpeed). Write a vivid, production-ready image-generation prompt plus art direction "
              "(composition, colors, text overlay, emotion) for this " + kind + ". Subject: " + name +
              ". Brief: " + brief)
    direction = gateway_chat(prompt, title="ed art direction")
    img_key = os.environ.get("IMAGE_API_KEY","") or os.environ.get("MESHY_API_KEY","")
    outdir = ART_DIR / (name.replace(" ","_")[:40] or "art")
    outdir.mkdir(parents=True, exist_ok=True)
    fp = outdir / (kind + "_" + datetime.now().strftime("%Y%m%d_%H%M%S") + ".md")
    fp.write_text("# " + name + " (" + kind + ")\n\n" + direction +
                  "\n\n---\nGeneration: " + ("ready (image key present)" if img_key else
                  "GATED - set IMAGE_API_KEY (2D) or MESHY_API_KEY (3D) to render"), encoding="utf-8")
    result = {"task_id":task_id,"type":kind,"name":name,"saved":str(fp),
              "generation":"ready" if img_key else "gated (needs IMAGE_API_KEY / MESHY_API_KEY)","status":"done"}
    store.complete_task(task_id, result)
    print(f"[ed] {kind} art direction for '{name}' saved -> {fp} (generation={result['generation']})", flush=True)
    return result

def main(argv=None):
    p = argparse.ArgumentParser(prog="ed", description="Artist bot (thumbnails/images/art)")
    p.add_argument("--config", default="config.yaml")
    p.add_argument("--dispatch", metavar="JSON")
    p.add_argument("--task-id", type=int, default=None)
    args = p.parse_args(argv)
    config = load_config(Path(args.config))
    store = StateStore(Path(config["company"]["db"]))
    if args.dispatch:
        payload = json.loads(args.dispatch)
        task_id = args.task_id or store.add_task(bot="ed", kind="art_job", payload=payload)
        run_art(payload, store, task_id); return 0
    print("[ed] nothing to do (use --dispatch). Ready for thumbnail/art briefs.")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
