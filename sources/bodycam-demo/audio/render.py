#!/usr/bin/env python3
"""Rendert die Testszenen im Headless-Browser (shot.mjs) und speichert sie als WAV.

Aufruf: python3 render.py <tools-Verzeichnis mit shot.mjs> <work-Verzeichnis> [szene ...]
Erwartet einen HTTP-Server im Repo-Wurzelverzeichnis auf Port 8952.
"""
import base64
import json
import os
import subprocess
import sys

ALL = ["shot_indoor", "burst_indoor", "shot_outdoor", "distance", "firefight", "steps_indoor", "steps_surfaces", "reload", "tinnitus", "body", "house", "death"]
URL = "http://127.0.0.1:8952/sources/bodycam-demo/audio/test/render.html?scene="


def main():
    tools, work = sys.argv[1], sys.argv[2]
    out = os.path.join(work, "scenes")
    os.makedirs(out, exist_ok=True)
    for name in sys.argv[3:] or ALL:
        r = subprocess.run(["node", "shot.mjs", URL + name, "-", "--ready", "window.__ready", "--wait", "50",
                            "--eval", "({info: window.__info, wav: window.__wav})", "--timeout", "180000"],
                           cwd=tools, capture_output=True, text=True, timeout=240)
        line = next((l for l in r.stdout.splitlines() if l.startswith("eval: ")), None)
        if line is None:
            print(name, "FEHLER", r.stdout[:600], r.stderr[:600])
            continue
        data = json.loads(line[6:])
        if not data["wav"]:
            print(name, "FEHLER", json.dumps(data["info"]))
            continue
        path = os.path.join(out, name + ".wav")
        with open(path, "wb") as f:
            f.write(base64.b64decode(data["wav"]))
        extra = [l for l in r.stdout.splitlines() if l and not l.startswith("eval: ")]
        print(name, json.dumps(data["info"]), *extra[:5], flush=True)


if __name__ == "__main__":
    main()
