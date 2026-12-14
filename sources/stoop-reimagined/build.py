#!/usr/bin/env python3
"""Assemble shell.html + parts/*.html and link css/*.css + js/*.js.

  python3 -I build.py                      -> ../../public/stoop-reimagined/
  python3 -I build.py --only 20 --out DIR  -> isolated preview with core + chapter 20 only
"""
import argparse, pathlib, shutil

ROOT = pathlib.Path(__file__).resolve().parent
ap = argparse.ArgumentParser()
ap.add_argument("--only", help="chapter number prefix, e.g. 20")
ap.add_argument("--out", help="output directory (default: public/stoop-reimagined)")
ap.add_argument("--no-editor", action="store_true", help="leave the editor page out and link to the original demo")
args = ap.parse_args()
with_editor = not args.no_editor and (ROOT / "editor" / "index.html").is_file()
out = pathlib.Path(args.out).resolve() if args.out else ROOT.parents[1] / "public" / "stoop-reimagined"

def wanted(p, shared):
    if p.name in shared:
        return True
    return not args.only or p.name.startswith(args.only + "-")

parts = [p for p in sorted((ROOT / "parts").glob("*.html")) if wanted(p, ())]
css = [p for p in sorted((ROOT / "css").glob("*.css")) if wanted(p, ("base.css", "board.css"))]
js = [p for p in sorted((ROOT / "js").glob("*.js")) if wanted(p, ("core.js",))]
css.sort(key=lambda p: {"base.css": "0", "board.css": "1"}.get(p.name, "2" + p.name))
js.sort(key=lambda p: "0" if p.name == "core.js" else "1" + p.name)

out.mkdir(parents=True, exist_ok=True)
for sub in ("assets", "vendor"):
    shutil.copytree(ROOT / sub, out / sub, dirs_exist_ok=True)
for sub, files in (("css", css), ("js", js)):
    shutil.rmtree(out / sub, ignore_errors=True)
    (out / sub).mkdir()
    for f in files:
        shutil.copy(f, out / sub / f.name)

html = (ROOT / "shell.html").read_text(encoding="utf-8")
html = html.replace("<!--CSS-->", "\n".join(f'<link rel="stylesheet" href="css/{p.name}">' for p in css))
html = html.replace("<!--PARTS-->", "\n".join(p.read_text(encoding="utf-8").strip() for p in parts))
html = html.replace("<!--JS-->", "\n".join(f'<script type="module" src="js/{p.name}"></script>' for p in js))
# until our own editor page exists, its links go to the original demo
if not with_editor:
    html = html.replace('href="editor/"', 'href="https://stoop.gg/editor/" target="_blank" rel="noopener"')
(out / "index.html").write_text(html, encoding="utf-8")
if with_editor:
    shutil.copytree(ROOT / "editor", out / "editor", dirs_exist_ok=True)
print(f"built {out}: {len(parts)} parts, {len(css)} css, {len(js)} js")
