# Static Pages

[LoggeL's KI-Spielplatz](https://loggel.github.io/static-pages/) collects browser games, 3D experiments, tools, websites and stories. The gallery is built from [projects.json](projects.json). It works as a static page, with client-side search, a random project picker and favorites stored in the browser.

## Add a project to the gallery

1. Put the static export in `public/<slug>/index.html`. Use a short, unique lowercase slug. Keep editable source files under `sources/<slug>/`.
2. Add one entry at the **top** of [projects.json](projects.json). For a site hosted elsewhere, add a full HTTPS `url` instead of a local export. A local entry looks like this.

   ```json
   {
     "slug": "kleine-umlaufbahn",
     "title": "Kleine Umlaufbahn",
     "categories": ["Spiele", "3D"],
     "description": "Steuere die Sonde mit einem einzigen Schub um den Planeten."
   }
   ```

3. Optionally add a `tags` string for search and an image at `previews/<slug>.webp`. SVG, JPEG, PNG and AVIF also work. The build scales raster previews down to at most 800 px wide. Without a preview the card gets a category icon.
4. Run `npm test` and `npm run build` at the repository root. Check the gallery and the project with `npm run preview`. Include the generated changes under `docs/` when publishing to GitHub Pages.

The first category supplies the card icon. Every category becomes a filter, including new ones. Vite generates the links, numbers and totals. No manual edits to `index.html` are needed. Only entries in `projects.json` appear in the gallery. An unlisted page in `public/` is still accessible by URL.

## Published pages

- **[Golf VII · Schrauberbox](https://loggel.github.io/static-pages/golf7-schrauberbox/)** is a German 3D workshop game for desktop and mobile. Take apart a Golf VII 1.6 TDI, inspect components in cross section, try different paint finishes and photograph the result. The sandbox and the 33-step timing belt course have separate local saves. The course also offers individual exercises and an exam. The simulation assumes an EA288 with engine code CLHA and uses example values for some torques. [Source and tests](sources/golf7-schrauberbox/). Run `npm ci && npm run build` there, then `npm run build` at the repository root.

- **[Laptop-Turm](https://loggel.github.io/static-pages/laptop-rack/)** is a German design page for a 3D-printable, stackable tower that holds seven laptops and tablets, one module per device. Add storeys in the 3D view, pull devices out, move the dock cable, check whether another laptop fits and download every part as STL or STEP. Includes a structural analysis (FEM) with stated targets. Calculated only, not printed yet. Parametric model, analysis, Blender scene and page: `sources/laptop-rack/`.

- **[Claude Opus 5.6 · Selbstporträt in fünf Räumen](https://loggel.github.io/static-pages/opus-5-6-selbstportraet/)** is an unofficial five-slide German presentation in which Claude Opus 5.6 introduces itself. A single printed paper ribbon runs through five rooms and becomes a number, a hand, a mountain, a shadow and finally a blank page. Every scene is modelled in code, rendered in Blender and loops as a video. Move with the arrow keys, press `F` for full screen and `N` for speaker notes with sources. Built by Claude, not published by Anthropic. Scene scripts, player and build: `sources/opus-5-6-selbstportraet/`.

- **[Hullbreach](https://loggel.github.io/static-pages/hullbreach/)** is a German 3D space battle simulator. Command one of seven warships, from a 66 m corvette to a 278 m battleship, across seven maps with four kinds of space station. Fight single battles, a nine-mission campaign or practise on a training ground. Ships are built from up to 7,190 parts that break off individually. Air escapes through the actual holes, and hulls split into drifting wrecks. Walk through 1,605 rooms, vent compartments to put out fires or fly the fighters yourself. Everything is procedural and ships as one HTML file. Needs a keyboard and mouse. Source and tests: `sources/hullbreach/`. Run `npm ci && npm run build` there, then copy `dist/index.html` to `public/hullbreach/`.

- **[Lichtkegel · Wie ein Museum hinschauen lernt](https://loggel.github.io/static-pages/future-skills-3d-opus/)** is a ten-slide German talk on design thinking and innovation for BA3000. A class can finish its worksheet without looking at the exhibits. A museum tries a different way to help children notice details. Press `S` to open a separate presenter window. [Offline slides](public/future-skills-3d-opus/index.html) · [Workshop](https://loggel.github.io/static-pages/future-skills-3d-opus/uebung.html) · [Source](sources/vortrag/).

- **[Welches Grau war’s?](https://loggel.github.io/static-pages/future-skills-3d/)** is a ten-slide German talk on design thinking and innovation for BA3000. A customer remembers the colour but needs the exact surface finish of a sample. The fictional consultation uses RENOLIT EXOFOL PX as its example. Press `S` to open a separate presenter window. [Offline slides](public/future-skills-3d/index.html) · [Workshop](https://loggel.github.io/static-pages/future-skills-3d/uebung.html) · [Source](sources/vortrag/).

- **[Warum steht Lea im Regen?](https://loggel.github.io/static-pages/im-regen/)** is a ten-slide German talk on design thinking and innovation for BA3000. A night shift worker waits in the rain beside an empty shelter. The view from her seat explains why. Press `S` to open a separate presenter window. [Offline slides](public/im-regen/index.html) · [Workshop](https://loggel.github.io/static-pages/im-regen/uebung.html) · [Source](sources/vortrag/).

- **[Stoop · On the front step](https://loggel.github.io/static-pages/stoop-reimagined/)** is a redesign concept for [stoop.gg](https://stoop.gg/), a home board for Discord servers, told as an English scroll story in 3D and 2D: clutter collapsing into one board, playable blocks, a mini editor, view permissions, the web page, integrations, a JSON-to-block lab, Discord themes and a three-step stoop. Built from the content of stoop.gg with made-up example servers; not the official site. Source, chapter contract and build script: `sources/stoop-reimagined/`.

- **[Golf 1 Cabrio · AKR mit CE2](https://loggel.github.io/static-pages/golf-1-cabrio-akr/)** is a German interactive wiring reference for fitting a 2.0 AKR engine, wiring harness and CE2 fuse box to a Golf 1 Cabriolet while keeping its instruments and switches. Explore 27 diagrams, compare 97 contacts and export a CSV checklist. The [3D viewer](https://loggel.github.io/static-pages/golf-1-cabrio-akr/#3d) shows the harness, both sides of the CE2, the cluster and the car. Routing is schematic. The plan flags connections that still need verification on the car. [Source and build](sources/golf-1-cabrio-akr/).

- **[Bruchwerk](https://loggel.github.io/static-pages/bruchwerk/)** is a German 3D demolition game with 36 missions and a sandbox. Time a rockfall to send a wave over a weir, pour molten metal into two molds or open a canal crossing for a loaded barge. Explore 247 city blocks and replay a collapse from a different angle. The WebGL 2 renderer, WebAssembly physics engine, assets and tests live in [sources/bruchwerk/](sources/bruchwerk/).

- **[Aschenschwur](https://loggel.github.io/static-pages/aschenschwur/)** is a German dark fantasy tower defense RPG. Combine seven damage types and parry six bosses across three regions. Each defeated boss leaves an echo you can equip on future runs. When the refuge falls, spend your souls on towers, spells, equipment and permanent talents. Upgrade the Aschenhof and send out patrols to gather embers and souls offline for up to 48 hours. An optional steward can run battles while the game is open. Source, art, tests and the offline packager live in `sources/aschenschwur/`.

- **[SV Horchheim 1:2 SV Obersülzen](https://loggel.github.io/static-pages/spielbericht-obersuelzen/)** covers the Bezirksliga Rheinhessen match on 8 November 2026. This German match report links 100 scenes to the original recording and includes annotated stills, tactical analysis, [player ratings](https://loggel.github.io/static-pages/spielbericht-obersuelzen/#bewertungen), both lineups and an [11-page PDF](https://loggel.github.io/static-pages/spielbericht-obersuelzen/spielbericht.pdf).

- **[Gassenkrone](https://loggel.github.io/static-pages/gassenkrone/)** is a German single-player strategy game. Lead a Stone Age settlement into the Middle Ages, assign jobs, develop eight plots and research 24 technologies. Fight for seven territories with animated 3D troops. Source, assets and tests are in `sources/gassenkrone/`.

- **[Fabelhain · Monster-Arena](https://loggel.github.io/static-pages/fabelhain/)** is a German PvE auto battler. Position and evolve 24 species, forge equipment from six components, and face six bosses that change tactics as their health falls. After 15 campaign waves, take the same team into endless mode. Source, art and tests are in `sources/fabelhain/`.

- **[Urspur · Jagd im Nebeltal](https://loggel.github.io/static-pages/urspur/)** is a first-person dinosaur hunting game. Track eight species, ride a quad through a mountain valley, display trophies, upgrade your gear and visit the [3D viewer](https://loggel.github.io/static-pages/urspur/Urspur-Dinos.html) to inspect their animation rigs. Source and simulation tests live in `sources/urspur/`.

- **[Dam Patrol](https://loggel.github.io/static-pages/dam-patrol/)** is a tower defense game in which the river itself is the enemy. Defend three rivers across 36 waves. Simulate gate schedules, specialize six tower types and earn stars for permanent upgrades. Each map has expert and endless modes. Sandbox lets you try any wave. Source, artwork and simulation tests live in `sources/dam-patrol/`.

- **[MONDFLUT · Du bist der Mond](https://loggel.github.io/static-pages/mondflut/)**: a German water-physics game in which you play the moon. Your gravity pulls the sea of tiny planets: gather water orbs, sling them, carry rain as a cloud and freeze dams across eight worlds and a sandbox. A 2D MLS-MPM particle fluid with two-way floating bodies, WebGL2 water rendering and synthesised sound, in vanilla JavaScript without a build step. Source: `sources/mondflut/`.

- **[Dein erster Lernpodcast · NotebookLM für die Praxisanleitung](https://loggel.github.io/static-pages/notebooklm-praxisanleitung/)** is an eight-step German guide for nursing educators. Click through real screenshots, check a fictional early-shift case against the sources, listen to a podcast excerpt, and inspect four generated slides. Includes optional narration and four group assignments. Source and tests in `sources/notebooklm-praxisanleitung/`.

- **[Creepshow · Die Villa Falkenstein](https://loggel.github.io/static-pages/creepshow-villa/)**: an interactive German paper theatre about the 2026 summer play of Kolpingtheater Ramsen, with nine playable key scenes. All art is hand-written SVG, all sound is synthesised in the browser. Source and build script: `sources/creepshow-villa/`.

- **[Sozialpädagogik RLP · Interaktive Lernplattform](https://loggel.github.io/static-pages/sozialpaedagogik-lernen/)**: German study material for the social pedagogy modules in Rheinland-Pfalz. The lessons explain pedagogical concepts through examples from childcare, after-school care, and youth services, with practice cases, flashcards, quizzes, and references. The state curriculum provides the topic outline. App source: `sources/sozialpaedagogik-lernen/`.

- **[Kindenheim 3D · Pfälzer Traktor-Welt](https://loggel.github.io/static-pages/kindenheim-3d/)**: an interactive 3D digital twin and playable tractor-driving game for Kindenheim (Rheinland-Pfalz, Germany), built from official 2026 LVermGeo RLP DGM1 LiDAR terrain, DOP20 orthophoto imagery, 5 handcrafted Blender 5.2 PBR landmarks (Evangelische Martinskirche, Rathaus, Weingut Kreutzenberger, Winzerhof &amp; Agri-Halle), 1,093 village buildings calibrated street-by-street across all 22 village streets (1,098 buildings total incl. 70 DOP20-verified infills, 290 smooth terrain-sloping stone walls/hedges/gates/cypresses &amp; drivable Kinderbach bridge), 69 aerial-matched GPU-instanced agricultural fields with breeze-sway animation (wheat, stubble, corn, sugar beets, sunflowers, meadows, wildflower strips, hedgerows, vineyard rose posts, straw stacks, Hochsitze &amp; Wegekreuze), Web Audio diesel engine, 6-checkpoint *Pfälzer Weinlese-Tour*, and a 78-shot Reality-vs.-3D benchmark suite with live perceptual diff heatmap. Editable source &amp; Blender scripts live in `sources/kindenheim-3d/`; static production bundle is published in `public/kindenheim-3d/` and `docs/kindenheim-3d/`.

- **[AQUALITH · Master of the Living Tide](https://loggel.github.io/static-pages/aqualith/)**: a 2.5D singleplayer water-physics puzzle game built around a real-time 128×72 FLIP/MAC fluid simulation and multi-pass WebGL2 optical water rendering (Snell refraction, animated underwater caustics, Beer-Lambert absorption, Schlick Fresnel speculars, and procedural Web Audio foley). Features Surge wave slinging, freehand Ice sculpting & simultaneous Shatter flash floods, Vortex Cannons, clickable Brass Diverter Valves, two-way Hydraulic Seesaws, floating Hydro-Mines, Hydro-Portals, water-conducted electric Hydro-Relays, Geyser Pumps, Buoyant Relic Arks, and Magma-to-Obsidian quenching across 7 campaign chapters and a Tide Lab sandbox (DE/EN). Source: `sources/aqualith/`.

- **[Cathrin Raasch Atelier · Website](https://atelier.logge.top/)**: German website for Cathrin Raasch Atelier, a seamstress in Ramsen (Pfalz) who sells handmade, vintage-inspired clothing on Etsy, built from her real shop data (14 products, 105 photos, reviews, profile) without live Etsy statistics. Dark, warm, cinematic "Nachtatelier" design (the winner of five concepts) with a scroll-driven making-of story, product detail dialogs, dates, links, a fitting-appointment planner, a two-click Google map and local-business JSON-LD. A small shop with an animated cart and a simulated checkout, plus a mobile-first mini-CMS (`/verwaltung/`) that edits banner, dates, links, featured products, atelier status and fitting bookings, synced live via localStorage and BroadcastChannel. Now lives in its own repository (`LoggeL/cathrin-raasch-atelier`) and is deployed via Dokploy; `/floraundgrete/` here only redirects there.

- **[StemStage](https://loggel.github.io/static-pages/stemstage/)**: a German, mobile-first classroom stem mixer. A dancing Three.js toy band plays the song; tap a musician to mute their instrument mid-song (they grey out and doze off), or use the waveform lanes with mute, solo and seek. Ships with four real songs (Green Day, KISS, Queen, Metallica) separated on a CUDA GPU (Mel-Band-RoFormer for vocals, BS-Roformer-SW for guitar, bass, drums and keys). The real songs are stored only AES-256-GCM-encrypted; the projector QR code carries the class password in the URL fragment so scanning unlocks them. Low-memory mode (32 kHz mono) for phones. Source, GPU separation and build scripts: `sources/stemstage/`.

- **[BandMixer 3D](https://loggel.github.io/static-pages/bandmixer-3d/)**: a German classroom stem mixer for phones and projectors where students mute or solo individual instruments mid-song by tapping a 3D band on stage or scrubbing multi-track waveform lanes, complete with a projector QR modal. Editable source and Demucs separation scripts: `sources/bandmixer-3d/`; separated audio stems live in `public/bandmixer-3d/songs/`.

- **[Wo treffen sich die Parabeln?](https://loggel.github.io/static-pages/nachhilfe-parabelschnittpunkte/)**: a 90-minute grade 9 tutoring lesson with a draggable graph ruler, term cards, a number line and a coordinate check. Editable source: `sources/nachhilfe-parabelschnittpunkte/`.

- **[PBT-Anlage](https://loggel.github.io/static-pages/pbt-anlage/)**: a German interactive 3D model of a schematic polybutylene terephthalate plant. Explore 15 process steps and six infrastructure groups, turn equipment shells transparent and follow animated material flows. The static viewer and its embedded model are in `public/pbt-anlage/`.
- **[Premiere · Theater-Sammelkartenspiel](https://loggel.github.io/static-pages/premiere-tcg/)**: a German game design plan for a Magic-style trading card game built from the roles of the Kolpingtheater Ramsen. Card costs, rarity and keywords are derived from the scripts (text share, scenes, questions, scene partners), and each of the five colours is a backdrop from one of the plays. The page has an animated sample turn, a booster opening, a script-to-card pipeline animation, a colour wheel, keyword-by-colour heatmaps, cost curves, a scene network and generated illustrations of fictional characters; technical notes are collapsed at the end. Vanilla JS without a build step. Source and image prompts: `sources/premiere-tcg/`.
- **[Kolping Ramsen · Klick-Prototyp](https://loggel.github.io/static-pages/kolping-ramsen-prototyp/)**: a clickable German prototype for the website relaunch of the Kolpingsfamilie Ramsen, built for a board demo. The public site has news, events (list and month view, iCal export), club pages and a photo review; the admin area is designed for older volunteers (18px+ type, 48px targets, icon-plus-text buttons, plain German, visible autosave, undo instead of confirm dialogs). A role bar switches between four demo people (admin, board, editor, member) to show role-based access: large-tile tasks, event and news editors, photo upload with in-browser compression, a board-only file store with folders, a minutes editor with live co-editing simulation, a permission matrix, an audit log, a trash bin and a guided tour. Sample data only; everything stays in localStorage and can be reset. Vanilla JS ES modules without a build step. Source and module conventions: `sources/kolping-ramsen-prototyp/`.
- **[Bodycam-Demo](https://loggel.github.io/static-pages/bodycam-demo/)**: a first-person tactical shooter in the browser, seen through a chest camera (Three.js/WebGL2). An abandoned house with baked Cycles lighting by day and night, a custom HDR pipeline (motion blur, auto exposure, lens, sensor noise), free-aim weapon handling with first-person arms, physics doors, bullet penetration, enemies with navigation, cover and ragdolls, and a layered WebAudio mix. Mouse/keyboard and touch. Unofficial fan tech demo, not affiliated with Reissad Studio; all content is self-made or CC0. Source and asset pipelines: `sources/bodycam-demo/`.

- **[Peel P50 · 3D](https://loggel.github.io/static-pages/peel-p50/)**: a procedural 3D model of the Peel P50 (1962–65), built without any image generation. The body is a signed distance field (rounded extrusions, smooth unions, a raked windscreen plane, wheel wells) meshed with surface nets and Newton-projected onto the iso-surface. Windows, seals and the door seam are 2D distance fields cut into the mesh along exact iso-lines. Wheels with knobbly tread, the single headlight, lamps, trim strips, the rear handle, wiper, mirror and cabin are parametric Three.js parts placed on the body by raymarching. The viewer has orbit controls, factory paints and a GLB download. Source and generator: `sources/peel-p50/`.
- **[Nachhilfe: 90 Minuten, drei Wege](https://loggel.github.io/static-pages/nachhilfe-quadratische-gleichungen/)**: a German 90-minute tutoring plan for quadratic equations (grade 9), matched to the three methods in the student's notebook (completing the square, taking square roots, zero-product property) rather than the learning page's grouping. A sticky lesson timer highlights the current phase; each phase has a goal, word-for-word prompts, exercises with step-by-step solutions to reveal, typical traps and deep links into the learning page. Includes a table of copying errors from the notebook, a quick method-choice round, a mini quiz, a printable worksheet (with or without solutions), a checklist and local notes. Source: `sources/nachhilfe-quadratische-gleichungen/`.

- **[Quadratische Gleichungen: drei Wege, ohne Formel](https://loggel.github.io/static-pages/quadratische-gleichungen/)**: a mobile-first German learning app for a grade-9 quiz (HÜ) on solving quadratic equations without the quadratic formula: graphically (interactive parabola and parabola-meets-line labs), by factoring (zero-product property, factoring out x, square roots, binomial formulas backwards, a sum-product pair finder) and by completing the square (animated area model and a step-by-step solver for your own equation). Every chapter has step-by-step worked examples, typical mistakes and checked exercises that understand inputs like `L = {−3; 2}`, plus a method chooser, a sorting game and an error detective, an endless randomized trainer with generated solutions, two timed practice quizzes with marking schemes, a printable one-page cheat sheet and a tutor's guide for a 90-minute lesson. Source (parts, build script, agent contract, Node tests): `sources/quadratische-gleichungen/`.

- **[LUMEN: Lichtdesign-Studio](https://loggel.github.io/static-pages/lumen/)**: a browser-based lighting design console in the spirit of grandMA3, Capture or WYSIWYG. Patch 83 fixtures across four universes (moving heads, LED PARs, pixel bars, strobes, blinders, seven lasers with fan, tunnel and scan patterns, sparkulars, CO2 jets and flame projectors), build looks in the programmer, store cues, run executors and a beat-synced timeline, and watch beams cut through haze on a live Three.js stage with bloom post-processing, an automatic show camera and onset-precise drum hits on a two-piece band with its live touring band (drum riser with seated drummer, frontman walking between mic and grand piano, plus bass, guitar and synth on podiums; generic low-poly placeholder figures). Ships with a complete demo show for "Drum Show" by Twenty One Pilots, programmed to a signal-verified song map at 164 BPM (structural cue names only). The song is **not** in the repo: put it locally at `public/lumen/audio/drum-show.mp3` (e.g. via `yt-dlp -x --audio-format mp3`; the folder is gitignored) or load it with the "Song laden" file dialog / drag & drop. Without the song, a synthesized beat click from the analysed beat grid keeps the demo running. Master volume and mute sit in the transport bar (`M`). Source: `sources/lumen/` (without `audio/` and `vendor/`).

- **[Haarästhetik · Quelle der Entspannung](https://loggel.github.io/static-pages/haaraesthetik-bernhardt/)**: a second, more refined redesign concept for the hair salon Haarästhetik Christian Bernhardt. A WebGL fountain hero that is first a pencil sketch and then paints itself in pastel watercolour from the spring outwards, with living water and cursor ripples; nine chapters that follow a day in the salon through its light (morning light to night) with colour shifts, a hair-length morph, a Great Lengths magnifier, Hårtræt care cards and a hair-tester lens, a wedding editorial and a vertical salon tour on mobile. Prices adapt to a hair-length switch. AI-generated imagery via Codex. Concept study, not affiliated with the salon. Source (parts, build script, agent contract): `sources/haaraesthetik-bernhardt/`.

- **[Haarästhetik · Die Chroma Edition](https://loggel.github.io/static-pages/haaraesthetik-edition/)**: a futuristic redesign concept for the hair salon Haarästhetik Christian Bernhardt in Kirchheim an der Weinstraße, staged in the style of the Shopify Editions Winter '26. Obsidian black and electric violet, eight numbered chapters (I–VIII), scroll-driven reveals and parallax, a particle ring, and AI-generated imagery. Concept study, not affiliated with the salon. Source: `sources/haaraesthetik-edition/`.

- **[Was der Berg behält: Roman vom Donnersberg](https://loggel.github.io/static-pages/was-der-berg-behaelt/)**: a complete German historical low-fantasy novel (~113,000 words) about the Celtic oppidum on the Donnersberg, 54–51 BC, and why it was abandoned. A glassmaker with a lightning-struck, singing ear, a courteous Etruscan-Roman prefect as antagonist, Gaulish myth (Taranis, the triad of water, tree and fire), magic that is always ambiguous. Built in a reader with part illustrations, table of contents, reading progress, light/ember themes, glossary pop-ups, and an appendix with characters, calendar and an afterword on fact versus fiction. Source (chapters, story bible, chapter plan, research dossiers, build script): `sources/was-der-berg-behaelt/`.

- **[Bildbeschreibung: Schritt für Schritt zum Bilddetektiv](https://loggel.github.io/static-pages/bildbeschreibung-klasse5/)**: a complete German grade-5 teaching unit on picture description. Lesson plan, 13 lessons plus a feedback lesson with word-for-word teacher prompts, 18 printable A4 worksheets with solutions, a poster and word bank, 12 homework tasks with varied checks and short tests, a 35-method kit, ten interactive learning games with a printable diploma, a projector mode (grid, zones, magnifier, Kim-game timer) and a class test with marking scheme. Nine consistent picture-book illustrations (incl. a spot-the-difference pair and a hidden-object picture) generated with Codex image generation. Source: `sources/bildbeschreibung-klasse5/`.

- **[DOPAMIN: Eine Nacht auf Koks](https://loggel.github.io/static-pages/dopamin/)**: the cocaine counterpart to SEROTONIN. Drag a rolled note along the line, then live through five acts (the line, the kick, king of the world, the spiral, the crash) driven by a small pharmacokinetic model: every line is a bolus, acute tolerance shrinks each high while pulse and blood pressure keep stacking. Recurring "one more line?" decisions (including calling the dealer), a crystal-shard WebGL shader, generative tech-house, paranoid crowds that turn to stare, alcohol and cocaethylene, nosebleeds, extrasystoles, regrettable voice messages, and a Sunday recap with per-line highs and safer-use info. Art/education project, no endorsement. Source: `sources/dopamin/`.

- **[SEROTONIN: Eine Nacht auf XTC](https://loggel.github.io/static-pages/serotonin/)**: an interactive, audiovisual night on ecstasy — without ecstasy. Swallow the pill, then live through six acts (wait, come-up, peak, plateau, comedown, Tuesday) with a WebGL kaleidoscope shader, lasers and a dancing crowd, generative Web Audio techno that follows your body, a live body HUD (pulse, temperature, hydration, jaw, pupils, serotonin tank), synapse and brain illustrations, a redose decision, and a recap of your own night plus safer-use info. Art/education project, no endorsement. Source: `sources/serotonin/`.

- **[Lino Heardle: Erkenne den Song](https://loggel.github.io/static-pages/lino-heardle/)**: a Heardle-style daily music quiz — 5 Lostboi Lino songs a day, starting from a 0.1-second snippet that grows with every skip or wrong guess. Source: `sources/lino-heardle/`; audio lives in `public/lino-heardle/audio/` (Deezer 30s previews).

- **[Veil: Face redaction that never uploads](https://loggel.github.io/static-pages/veil/)**: a browser-only face-censoring studio. Two BlazeFace models run on-device via WASM to find faces, which can then be blurred, mosaicked, inked out or glyph-covered and exported at full resolution — metered at one credit per redacted face, with a working (test-mode) checkout, ledger and export library. Source: `sources/veil/`.

- **[RECTIFY 2: Trennkolonnen-Simulator](https://loggel.github.io/static-pages/rectify-trennkolonne/)**: a dynamic distillation lab with six real fluids, NRTL, coupled energy and material balances, variable liquid inventories, eight scenarios, PI control, and local export. Includes a German guide to assumptions, sources, and validation. Source and test instructions: `sources/rectify-trennkolonne/README.md`.

- **[Xenon: Your server. Your rules.](https://loggel.github.io/static-pages/xenon-reimagined/)**: an interactive redesign with a restore demo, copyable commands, feature tabs, community templates, FAQs, and dark/light themes. Source: `sources/xenon-reimagined/`.

- **[ShareX: Capture without limits](https://loggel.github.io/static-pages/sharex-capture-reimagined/)**: an interactive capture playground with real-time 3D, original ShareX branding, region selection, callouts, and PNG export. Source: `sources/sharex-capture-reimagined/`.

1. **[Creepshow — Probenplan](https://loggel.github.io/static-pages/theater-probenplan-prototyp/)** — a clickable rehearsal, attendance, and calendar prototype for Kolpingtheater Ramsen.
2. **[Spiel. Bewegung. Haltung.](https://loggel.github.io/static-pages/bewegungserziehung-uw1/)** — a deliberately maximalist, source-labeled lesson report about movement education.
3. **[ShareX — The Capture Engine](https://github.com/LoggeL/sharex-capture-engine)** — a cinematic Three.js redesign of the ShareX website.
4. **[ShareX — Afterimage Lab](https://github.com/LoggeL/sharex-afterimage-lab)** — a bio-digital editorial redesign featuring original imagegen artwork.
5. **[ShareX — Windows 98 Edition](https://github.com/LoggeL/sharex-win98)** — a full interactive desktop simulation with draggable windows, capture workflows, upload queues, and responsive pocket mode.

The collection combines pages hosted in this repository with links to experiments in independent repositories. Editable sources for locally hosted pages live under `sources/`; their static exports are published through `public/` and `docs/`.

## Local development

```bash
npm install
npm run dev
```

Build the committed GitHub Pages artifact into `docs/`:

```bash
npm run build
```

The project is a small Vite gallery. Its production artifact is committed to `docs/` for GitHub Pages.
The editable source for the Creepshow rehearsal planner lives in
`sources/theater-probenplan-prototyp/`; its static export is published below the matching folder in `public/` and `docs/`.

## Live site

- [Golf VII · Schrauberbox](https://loggel.github.io/static-pages/golf7-schrauberbox/)
- [Claude Opus 5.6 · Selbstporträt in fünf Räumen](https://loggel.github.io/static-pages/opus-5-6-selbstportraet/)
- [Lichtkegel · Ein Museum lernt hinschauen](https://loggel.github.io/static-pages/future-skills-3d-opus/)
- [Welches Grau war’s? · Future Skills 3D](https://loggel.github.io/static-pages/future-skills-3d/)
- Stoop redesign concept: <https://loggel.github.io/static-pages/stoop-reimagined/>
- [Golf 1 Cabrio · AKR mit CE2](https://loggel.github.io/static-pages/golf-1-cabrio-akr/)
- [Bruchwerk](https://loggel.github.io/static-pages/bruchwerk/)
- [Aschenschwur](https://loggel.github.io/static-pages/aschenschwur/)
- Fabelhain · Monster-Arena: <https://loggel.github.io/static-pages/fabelhain/>
- Urspur: <https://loggel.github.io/static-pages/urspur/>
- Dam Patrol: <https://loggel.github.io/static-pages/dam-patrol/>
- Gallery: <https://loggel.github.io/static-pages/>
- Dein erster Lernpodcast: <https://loggel.github.io/static-pages/notebooklm-praxisanleitung/>
- Creepshow · Die Villa Falkenstein: <https://loggel.github.io/static-pages/creepshow-villa/>
- Sozialpädagogik RLP Interaktive Lernplattform: <https://loggel.github.io/static-pages/sozialpaedagogik-lernen/>
- AQUALITH · Master of the Living Tide: <https://loggel.github.io/static-pages/aqualith/>
- Cathrin Raasch Atelier website: <https://atelier.logge.top/>
- Premiere game design plan: <https://loggel.github.io/static-pages/premiere-tcg/>
- Kolping Ramsen clickable prototype: <https://loggel.github.io/static-pages/kolping-ramsen-prototyp/>
- Quadratische Gleichungen learning app: <https://loggel.github.io/static-pages/quadratische-gleichungen/>
- LUMEN lighting design studio: <https://loggel.github.io/static-pages/lumen/>
- Haarästhetik · Quelle der Entspannung (redesign concept): <https://loggel.github.io/static-pages/haaraesthetik-bernhardt/>
- Haarästhetik Chroma Edition (redesign concept): <https://loggel.github.io/static-pages/haaraesthetik-edition/>
- Was der Berg behält (novel): <https://loggel.github.io/static-pages/was-der-berg-behaelt/>
- Bildbeschreibung teaching unit: <https://loggel.github.io/static-pages/bildbeschreibung-klasse5/>
- DOPAMIN night simulation: <https://loggel.github.io/static-pages/dopamin/>
- SEROTONIN night simulation: <https://loggel.github.io/static-pages/serotonin/>
- Veil face redaction studio: <https://loggel.github.io/static-pages/veil/>
- RECTIFY distillation column simulator: <https://loggel.github.io/static-pages/rectify-trennkolonne/>
- Creepshow rehearsal planner: <https://loggel.github.io/static-pages/theater-probenplan-prototyp/>
- Bewegungserziehung lesson report: <https://loggel.github.io/static-pages/bewegungserziehung-uw1/>
- ShareX redesign: <https://loggel.github.io/sharex-capture-engine/>
- ShareX Afterimage Lab: <https://loggel.github.io/sharex-afterimage-lab/>
- ShareX Windows 98 Edition: <https://loggel.github.io/sharex-win98/>
