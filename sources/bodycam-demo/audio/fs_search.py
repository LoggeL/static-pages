#!/usr/bin/env python3
"""Sucht CC0-Klänge auf freesound.org (ohne Konto). Aufruf: fs_search.py "query" ["query" ...] [--n 12] [--sort downloads]"""
import html
import re
import sys
import time
import urllib.parse
import urllib.request

UA = "bodycam-demo-assets/1.0"


def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=40) as r:
        return r.read().decode("utf-8", "replace")


def search(query, sort=None, dur=None):
    flt = 'license:"Creative Commons 0"'
    if dur:
        flt += f" duration:[{dur[0]} TO {dur[1]}]"
    params = {"q": query, "f": flt}
    if sort == "downloads":
        params["s"] = "Downloads count high"
    page = fetch("https://freesound.org/search/?" + urllib.parse.urlencode(params))
    out = []
    for block in re.findall(r'class="bw-player"(.*?)tabindex="0"', page, flags=re.S):
        a = dict(re.findall(r'data-([a-z0-9-]+)="([^"]*)"', block))
        if "sound-id" not in a:
            continue
        out.append({
            "id": int(a["sound-id"]),
            "user": html.unescape(a.get("username", "")),
            "title": html.unescape(a.get("title", "")),
            "dur": float(a.get("duration", 0)),
            "dl": int(a.get("num-downloads", 0)),
            "mp3": a.get("mp3", ""),
        })
    return out


def main():
    args = sys.argv[1:]
    n, sort, dur, queries = 12, None, None, []
    while args:
        a = args.pop(0)
        if a == "--n":
            n = int(args.pop(0))
        elif a == "--sort":
            sort = args.pop(0)
        elif a == "--dur":
            dur = args.pop(0).split(":")
        else:
            queries.append(a)
    for q in queries:
        print(f"== {q}")
        for r in search(q, sort, dur)[:n]:
            print(f"  {r['id']:>7} {r['dur']:7.2f}s {r['dl']:>6}dl  {r['title'][:70]!s:70} [{r['user'][:20]}]")
        time.sleep(0.6)


if __name__ == "__main__":
    main()
