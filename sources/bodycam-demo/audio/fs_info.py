#!/usr/bin/env python3
"""Zeigt Lizenz, Autor und Beschreibung einzelner freesound-Klänge. Aufruf: fs_info.py <id> [<id> ...]"""
import html
import re
import sys
import time
import urllib.request

UA = "bodycam-demo-assets/1.0"


def fetch(url, binary=False):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=60) as r:
        data = r.read()
        return (data, r.geturl()) if binary else (data.decode("utf-8", "replace"), r.geturl())


def info(sound_id):
    page, url = fetch(f"https://freesound.org/s/{sound_id}/")
    # Die Lizenz steht im Seitenkopf des Klangs als Link auf creativecommons.org
    links = re.findall(r'href="(https?://creativecommons\.org/[^"]+)"', page)
    title = re.search(r'<meta property="og:title" content="([^"]*)"', page)
    desc = re.search(r'<div id="soundDescriptionSection"[^>]*>(.*?)</div>', page, flags=re.S)
    if not desc:
        desc = re.search(r'<meta name="description" content="([^"]*)"', page)
    author = re.search(r"/people/([^/\"]+)/sounds/%d/" % sound_id, url + page)
    mp3 = re.search(r'data-mp3="([^"]+)"', page)
    text = html.unescape(re.sub(r"<[^>]+>", " ", desc.group(1))) if desc else ""
    return {
        "id": sound_id,
        "url": url,
        "title": html.unescape(title.group(1)) if title else "",
        "author": html.unescape(author.group(1)) if author else "",
        "licenses": sorted(set(links)),
        "cc0": any("publicdomain/zero" in u for u in links),
        "other_cc": any("/licenses/" in u for u in links),
        "desc": re.sub(r"\s+", " ", text).strip(),
        "mp3": mp3.group(1) if mp3 else "",
    }


if __name__ == "__main__":
    for arg in sys.argv[1:]:
        i = info(int(arg))
        print(f"{i['id']} | cc0={i['cc0']} other={i['other_cc']} | {i['author']} | {i['title']}")
        print("   ", i["desc"][:420])
        time.sleep(0.5)
