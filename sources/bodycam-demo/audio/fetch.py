#!/usr/bin/env python3
"""Lädt die freesound-Quellen aus sources.py (HQ-Vorschau, CC0 je Klang geprüft) nach <raw>/fs/<id>/.

Aufruf: python3 -I fetch.py <raw-Verzeichnis> <skript-Verzeichnis>
Ergebnis: <skript-Verzeichnis>/sources.lock.json mit Autor, Titel, Lizenz und URL je Datei.
"""
import json
import os
import sys
from concurrent.futures import ThreadPoolExecutor, as_completed

sys.path.insert(0, sys.argv[2])
from fs_info import fetch, info  # noqa: E402
from sources import FREESOUND  # noqa: E402


def grab(raw, group, sid):
    key = str(sid)
    folder = os.path.join(raw, "fs", key)
    target = os.path.join(folder, key + ".mp3")
    i = info(sid)
    if not i["cc0"] or i["other_cc"] or not i["mp3"]:
        return key, None, f"VERWORFEN {sid}: cc0={i['cc0']} other={i['other_cc']}"
    mp3 = i["mp3"].replace("-lq.mp3", "-hq.mp3")
    data, _ = fetch(mp3, binary=True)
    os.makedirs(folder, exist_ok=True)
    with open(target + ".part", "wb") as f:
        f.write(data)
    os.replace(target + ".part", target)
    entry = {"group": group, "title": i["title"], "author": i["author"], "license": "CC0 1.0",
             "page": i["url"], "file": mp3, "desc": i["desc"][:300]}
    return key, entry, f"ok {group:<12} {sid:>7} {len(data) // 1024:>6} KB  {i['title'][:60]}"


def main():
    raw, here = sys.argv[1], sys.argv[2]
    lock_path = os.path.join(here, "sources.lock.json")
    lock = json.load(open(lock_path)) if os.path.exists(lock_path) else {}
    todo = [(g, sid) for g, ids in FREESOUND.items() for sid in ids
            if not (str(sid) in lock and os.path.exists(os.path.join(raw, "fs", str(sid), f"{sid}.mp3")))]
    print(f"{len(todo)} zu laden", flush=True)
    # vier gleichzeitige Anfragen, mehr will man freesound nicht zumuten
    with ThreadPoolExecutor(4) as pool:
        futures = {pool.submit(grab, raw, g, sid): sid for g, sid in todo}
        for fut in as_completed(futures):
            try:
                key, entry, msg = fut.result()
                if entry:
                    lock[key] = entry
                print(msg, flush=True)
            except Exception as e:  # einzelne Ausfälle überspringen
                print(f"FEHLER {futures[fut]}: {e}", flush=True)
            with open(lock_path, "w") as f:
                json.dump(dict(sorted(lock.items(), key=lambda kv: int(kv[0]))), f, indent=1, ensure_ascii=False)
    print(f"{len(lock)} Quellen")


if __name__ == "__main__":
    main()
