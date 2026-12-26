#!/usr/bin/env python3
"""NSFW moderation helper for MuseTube.

Reads image paths from argv, runs NudeNet (bundled 320n.onnx model, fully
local — no image ever leaves the server), and prints one JSON object:
{"detections": [{"image": path, "class": label, "score": float}, ...]}
Only detection metadata is printed; the caller decides the verdict.
"""
import json
import sys


def main() -> int:
    paths = sys.argv[1:]
    out = []
    try:
        from nudenet import NudeDetector
    except Exception as e:  # pragma: no cover - environment problem
        print(json.dumps({"error": f"nudenet unavailable: {e}"}))
        return 2
    detector = NudeDetector()
    for p in paths:
        try:
            for d in detector.detect(p):
                out.append({"image": p, "class": d.get("class", ""), "score": float(d.get("score", 0))})
        except Exception as e:
            print(json.dumps({"error": f"detect failed for {p}: {e}"}))
            return 3
    print(json.dumps({"detections": out}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
