#!/usr/bin/env python3
"""Inspect GLB models before staging them in a Three.js scene.

Reports mesh/material/texture counts, per-mesh POSITION extents, and the model's
forward direction derived from wheel node names (_fl/_fr vs _rl/_rr).
Orient by that vector, not by the longest bounding-box axis.

Usage:
    python glb_inspect.py path/to/model1.glb [model2.glb ...]

Stdlib only. Exit code 0 on success, 1 if any file is not a valid GLB.
"""
import json
import math
import struct
import sys


def glb_json(path):
    with open(path, "rb") as f:
        data = f.read()
    magic, version, length = struct.unpack("<III", data[:12])
    if magic != 0x46546C67:  # 'glTF'
        raise ValueError(f"not a GLB (magic {magic:#x})")
    off = 12
    while off < len(data):
        clen, ctype = struct.unpack("<II", data[off:off + 8])
        chunk = data[off + 8:off + 8 + clen]
        if ctype == 0x4E4F534A:  # 'JSON'
            return json.loads(chunk.decode("utf-8"))
        off += 8 + clen
    raise ValueError("no JSON chunk found")


def wheel_forward(nodes):
    """Return (forward_vector, yaw_deg_to_face_+X) from wheel node translations."""
    wheels = {}
    for n in nodes:
        nm = (n.get("name") or "").lower()
        if not any(k in nm for k in ("wheel", "tyre", "tire")):
            continue
        t = n.get("translation", [0, 0, 0])
        if any(k in nm for k in ("_fl", "_fr", "front")):
            wheels.setdefault("front", []).append(t)
        elif any(k in nm for k in ("_rl", "_rr", "rear")):
            wheels.setdefault("rear", []).append(t)
    if "front" not in wheels or "rear" not in wheels:
        return None, None

    def avg(lst):
        return [sum(v[k] for v in lst) / len(lst) for k in range(3)]

    F, R = avg(wheels["front"]), avg(wheels["rear"])
    f = [F[k] - R[k] for k in range(3)]
    yaw = round(math.degrees(math.atan2(f[2], f[0])), 1)
    return [round(x, 3) for x in f], yaw


def inspect(path):
    j = glb_json(path)
    mats = [m.get("name", "?") for m in j.get("materials", [])]
    extents = []
    for mesh in j.get("meshes", []):
        for prim in mesh.get("primitives", []):
            acc = prim.get("attributes", {}).get("POSITION")
            if acc is None:
                continue
            a = j["accessors"][acc]
            if "min" in a and "max" in a:
                size = [a["max"][i] - a["min"][i] for i in range(3)]
                extents.append((mesh.get("name", "?"), round(max(size), 3)))
    fwd, yaw = wheel_forward(j.get("nodes", []))
    print(f"== {path}")
    print(f"   meshes={len(j.get('meshes', []))} materials={len(mats)} "
          f"images={len(j.get('images', []))} animations={len(j.get('animations', []))}")
    print("   largest meshes:", sorted(extents, key=lambda x: -x[1])[:3])
    print("   materials:", ", ".join(mats[:10]) + (" ..." if len(mats) > 10 else ""))
    print(f"   forward(vec)={fwd}  yaw_to_face_+X_deg={yaw}")


def main(argv):
    if not argv:
        print(__doc__)
        return 2
    rc = 0
    for p in argv:
        try:
            inspect(p)
        except Exception as e:
            print(f"== {p}\n   ERROR: {e}")
            rc = 1
    return rc


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
