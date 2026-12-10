// Bündelt src/ nach public/bodycam-demo/game.js, kopiert den Draco-Decoder und setzt Versionsmarken.
// node tools/build.mjs [--publish]   (--publish spiegelt public/bodycam-demo nach docs/bodycam-demo)
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.resolve(here, "..");
const repo = path.resolve(src, "../..");
const out = path.join(repo, "public/bodycam-demo");
const require = createRequire(path.join(repo, "package.json"));
const esbuild = require("esbuild");

// Noch fehlende Module (parallel entwickelt) durch Stubs ersetzen
const stubs = {
  "enemy/manager.js": "export class EnemyManager{constructor(){this.total=0;this.aliveCount=1;this.materials=[]}spawn(){}update(){}hitscan(){return null}damage(){}capsules(){return[]}blockers(){return[]}dispose(){}}",
  "audio/engine.js": "export class AudioEngine{constructor(){return new Proxy(this,{get:(t,k)=>k==='then'?undefined:()=>Promise.resolve()})}}",
};
const stubPlugin = {
  name: "stubs",
  setup(b) {
    b.onResolve({ filter: /(enemy\/manager|audio\/engine)\.js$/ }, (args) => {
      const full = path.resolve(args.resolveDir, args.path);
      if (fs.existsSync(full)) return undefined;
      const key = Object.keys(stubs).find((k) => full.endsWith(k));
      console.warn(`STUB: ${key} fehlt`);
      return { path: key, namespace: "stub" };
    });
    b.onLoad({ filter: /.*/, namespace: "stub" }, (args) => ({ contents: stubs[args.path], loader: "js" }));
  },
};

const dracoSrc = path.join(src, "node_modules/three/examples/jsm/libs/draco/gltf");
const dracoOut = path.join(out, "vendor/draco");
fs.mkdirSync(dracoOut, { recursive: true });
for (const f of ["draco_decoder.js", "draco_decoder.wasm", "draco_wasm_wrapper.js"]) {
  const from = fs.existsSync(path.join(dracoSrc, f)) ? path.join(dracoSrc, f) : path.join(dracoSrc, "..", f);
  fs.copyFileSync(from, path.join(dracoOut, f));
}

function hashDir(dir, h) {
  if (!fs.existsSync(dir)) return;
  for (const name of fs.readdirSync(dir).sort()) {
    const p = path.join(dir, name);
    const s = fs.statSync(p);
    if (s.isDirectory()) hashDir(p, h);
    else if (name !== ".DS_Store") { h.update(path.relative(out, p)); h.update(fs.readFileSync(p)); }
  }
}
const assetHash = createHash("sha256");
hashDir(path.join(out, "assets"), assetHash);
const assetVersion = assetHash.digest("hex").slice(0, 10);

const dev = process.argv.includes("--dev");
await esbuild.build({
  entryPoints: [path.join(src, "src/main.js")],
  bundle: true,
  format: "esm",
  target: ["es2022"],
  outfile: path.join(out, "game.js"),
  minify: !dev,
  sourcemap: dev ? "inline" : false,
  legalComments: "eof",
  nodePaths: [path.join(src, "node_modules")],
  banner: { js: `window.__ASSET_VERSION__=${JSON.stringify(assetVersion)};` },
  plugins: [stubPlugin],
  logLevel: "warning",
});

const jsVersion = createHash("sha256").update(fs.readFileSync(path.join(out, "game.js"))).digest("hex").slice(0, 10);
const cssVersion = createHash("sha256").update(fs.readFileSync(path.join(out, "styles.css"))).digest("hex").slice(0, 10);
const htmlPath = path.join(out, "index.html");
fs.writeFileSync(htmlPath, fs.readFileSync(htmlPath, "utf8")
  .replace(/game\.js\?v=[\w]+/, `game.js?v=${jsVersion}`)
  .replace(/styles\.css\?v=[\w]+/, `styles.css?v=${cssVersion}`));

// Quellenverzeichnis aus den Teil-Dateien zusammensetzen
const assetsDir = path.join(out, "assets");
const parts = fs.readdirSync(assetsDir).filter((f) => /^CREDITS-.*\.md$/.test(f)).sort();
if (parts.length) {
  fs.writeFileSync(path.join(assetsDir, "CREDITS.md"),
    "# Quellen und Lizenzen\n\n" + parts.map((f) => fs.readFileSync(path.join(assetsDir, f), "utf8").trim()).join("\n\n") + "\n");
}

if (process.argv.includes("--publish")) {
  const docs = path.join(repo, "docs/bodycam-demo");
  fs.rmSync(docs, { recursive: true, force: true });
  fs.cpSync(out, docs, { recursive: true, filter: (p) => !p.endsWith(".DS_Store") });
}
console.log(`ok: game.js ${(fs.statSync(path.join(out, "game.js")).size / 1024).toFixed(0)} KB, Assets v${assetVersion}`);
