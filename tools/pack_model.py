"""Packs the app's meshes (spindle: Fold/fold.json + fold.bin) for the web: 16-bit planes, delta coded, gzipped."""
import gzip, json, struct, sys
from pathlib import Path
import numpy as np

src, out = Path(sys.argv[1]), Path(sys.argv[2])
table, data = json.loads((src / "fold.json").read_text()), (src / "fold.bin").read_bytes()
blob, parts = bytearray(), []

def plane(values):
    """Quantise one float column to 16 bits, store the differences."""
    lo, hi = float(values.min()), float(values.max())
    step = (hi - lo) / 65535 or 1.0
    q = np.round((values - lo) / step).astype(np.int64)
    d = np.diff(q, prepend=0).astype(np.uint16)
    # high bytes and low bytes apart: gzip likes it
    blob.extend((d >> 8).astype(np.uint8).tobytes() + (d & 255).astype(np.uint8).tobytes())
    return [lo, step]

for p in table["parts"]:
    n = p["vertexCount"]
    v = np.frombuffer(data, "<f4", n * 10, p["vertexOffset"]).reshape(n, 10)
    cols = 10 if p["ao"] else 8
    entry = {"name": p["name"], "ao": p["ao"], "count": n, "offset": len(blob), "columns": [plane(v[:, c]) for c in range(cols)], "groups": []}
    for e in p["elements"]:
        idx = np.frombuffer(data, "<u4", e["count"], e["offset"]).astype(np.int64)
        d = np.diff(idx, prepend=0)
        z = ((d << 1) ^ (d >> 63)).astype(np.uint32)
        start = len(blob)
        for s in (0, 8, 16): blob.extend(((z >> s) & 255).astype(np.uint8).tobytes())
        entry["groups"].append({"material": e["material"], "count": e["count"], "offset": start})
    parts.append(entry)
out.mkdir(exist_ok=True)
(out / "model.json").write_text(json.dumps({"points": table["points"], "parts": parts}, separators=(",", ":")))
(out / "model.bin.gz").write_bytes(gzip.compress(bytes(blob), 9, mtime=0))
print(len(data), "->", (out / "model.bin.gz").stat().st_size)
