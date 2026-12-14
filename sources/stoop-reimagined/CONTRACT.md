# Stoop, told visually · contract for all chapter agents

**The user's ask, verbatim:** "https://stoop.gg/ this page is really boring. i want you to take the content on the page and make it super fancy. use one subagent for each part you want to explain. don't use too much text but keep it visual. Feel free to use 3d and 2d visualizations and try to tell a good story of what it does that way. [...] Make it extra fancy."

**What we build:** one long scroll story in English. Art direction: **evening on the front step** (a "stoop"). Deep night blue-black, a warm orange porch light (the Stoop brand), Discord blurple as second light, cream type. Think award-site craft: bold composition, depth, motion tied to scroll and pointer, tactile micro-interactions. The visual explains; the text only labels.

## Story (your neighbours)
| NN | section id | rail title | what it explains |
|----|-----------|------------|------------------|
| 00 | hero | Home | one board on your server's front step |
| 10 | chaos | The mess | pins, reaction roles, forgotten commands collapse into one board |
| 20 | blocks | Blocks | the blocks, live and clickable |
| 30 | editor | Editor | drag, drop, save |
| 40 | views | Views | who sees which board |
| 50 | web | On the web | the same board as a web page |
| 60 | integrations | Integrations | blocks from other services and bots |
| 70 | bots | Bots | developers: JSON in, block out |
| 80 | themes | Themes | follows each member's Discord theme |
| 90 | start | Start | three setup steps = three steps up the stoop |
| 95 | faq | Questions | answers, final CTA, footer |

## Files
Folder: `sources/stoop-reimagined/` in this repository
- You create **only** `parts/NN-name.html`, `css/NN-name.css`, `js/NN-name.js` with your NN.
- Lead owns `shell.html`, `css/base.css`, `css/board.css`, `js/core.js`, `build.py`, `assets/`, `vendor/`: **do not edit**. Work around gaps in your own files and report real core bugs.
- No git commands. Do not touch `public/`, `docs/` or other folders of the repo. Do not use the shared Browser pane and do not start servers. No external requests (no CDNs, web fonts, remote images) and nothing downloaded.
- Read `CONTENT.md` (the only source of facts), `js/core.js` and `css/base.css` + `css/board.css` before writing.

## Markup
```html
<section class="chapter" id="blocks" data-title="Blocks" data-glow="#5865f2"> … </section>
```
`data-glow` tints the page's ambient light while your chapter is centred (from JS use `S.glow(color)`, never set `--glow` on body). No `<h1>` except in the hero; use `<h2 class="h-chap">`.
`.chapter` has padding and min-height 100svh; override inside `#yourid` if you pin. Note: `overflow:hidden` on an ancestor breaks `position:sticky` (use `overflow:clip`).

## CSS
Scope **every** selector under `#yourid`. Prefix keyframe names with your id. Tokens and type classes are in base.css (`.eyebrow .h-chap .lede .h-sub .note .grad .btn .btn-porch .chip .wrap .pin .rv`). Board block styles are in board.css (`.sboard`, `.sb`, themes via `data-theme="dark|ash|onyx|light"`, colour via `--s-accent`).

## JS (ES module)
```js
import { S, THREE } from './core.js';
```
- `S.reduce, S.fine, S.mobile, S.vw, S.vh, S.pointer {nx,ny}, S.clamp, S.lerp, S.smooth(v,a,b), S.damp(cur,target,lambda,dt)`
- `S.onFrame((t,dt)=>{}, el)`: shared rAF loop, runs only while el is near the viewport. Do not start your own loops.
- `data-scroll` on an element → core keeps CSS var `--p` (0..1 pin progress) updated; `S.progress(el)` same as number. `data-through` → `--t`; `S.through(el)`.
- `S.stage(canvas, {fov, z, init(api), frame(api,t,dt), resize(api)})`: lazy Three.js renderer that handles size, DPR and visibility. `api = {THREE, canvas, renderer, scene, camera, width, height, render}`; set `api.render` for a composer. Give the canvas `class="stage"` and size it with CSS. Without WebGL the canvas parent gets `.no-webgl`: add a `.webgl-fallback` element there.
- Addons: `import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'`, also `loaders/SVGLoader.js`, `environments/RoomEnvironment.js`, `postprocessing/{EffectComposer,RenderPass,UnrealBloomPass,OutputPass,ShaderPass}.js`. Nothing else is vendored. Note UnrealBloomPass does not preserve canvas transparency; if you use it, render on an opaque background colour that matches `--ink` (#0a0a12) or fake glow with additive sprites (preferred).
- `S.ui.block(type, serverKey, extraClass)`, `S.ui.board(serverKey, {types, theme, className})` → HTML strings; `S.ui.wire(rootEl)` makes polls/roles/buttons work. Types: `S.ui.types`. Data: `S.servers`.
- `S.tex(type, {server, w, h, theme})` → CanvasTexture of a block card for 3D (`await S.fontsReady` first).
- `S.whenVisible(el, cb)`, `S.initReveal(rootEl)` for injected `.rv` / `[data-words]` markup.
- Reveal: `class="rv"` (style="--d:.1s" delays), `data-words` on headlines.
- Logo: `assets/stoop-mark.svg`.

## Rules
- **Little text.** Headline ≤ 7 words (the hero keeps the original headline), one lede ≤ 20 words, short labels. Beyond the mock UI, ≤ 60 words per chapter (the FAQ hides its answers until asked).
- **Facts only** from CONTENT.md. No invented numbers, testimonials or features. Example servers are made up and may be shown as such. Don't use other companies' logos; letter tiles like stoop.gg does.
- **Every chapter has its own composition** and a centrepiece visualisation that explains its idea. No generic card grids.
- **Mobile first-class:** 390×844, no horizontal scroll, 16px gutters, touch targets ≥ 40px, every hover has a tap equivalent, never trap touch scrolling on a canvas (`touch-action: pan-y`).
- **Height budget:** pinned scroll scenes ≤ 280vh total; otherwise about one screen. Nothing important may sit under the 64px fixed header.
- **Reduced motion** (`S.reduce`): no scroll-jacked or autoplaying motion; show the meaningful end state.
- **Performance:** at most one WebGL canvas per chapter, few draw calls, no per-frame layout reads on many nodes, animate transform/opacity.
- **A11y:** real buttons, visible focus, `aria-hidden` on decorative canvas plus a text alternative, `aria-live` for changing answers.
- Content must be readable without scrolling tricks: if JS fails nothing essential should stay invisible forever.

## Test until it looks great
`SCRATCH` = a temporary folder outside the repository that holds the headless screenshot script `shot.cjs` (replace NN)
```bash
cd sources/stoop-reimagined
python3 -I build.py --only NN --out $SCRATCH/pv-NN
node $SCRATCH/shot.cjs $SCRATCH/pv-NN $SCRATCH/pv-NN/d --at "#yourid:0,#yourid:0.5,#yourid:1"
node $SCRATCH/shot.cjs $SCRATCH/pv-NN $SCRATCH/pv-NN/m --w 390 --h 844 --at "#yourid:0,#yourid:0.5,#yourid:1"
```
Options: `--reduce`, `--full`, `--click "sel1;;sel2"` (before each shot), `--eval "js expression"`. Look at the JPGs with the Read tool. In your isolated preview your section is the only one, so it starts at the page top. Iterate at least twice: judge the screenshots like a picky art director (overlaps, clipped text, empty space, weak contrast, dull composition) and fix what you see. Finish with zero console errors.

## Report back (≤ 150 words)
What you built, what you verified in screenshots, what you could not verify, core bugs. Do not paste code.
