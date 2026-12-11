import * as THREE from "three";
import { Assets } from "./core/assets.js";
import { Input } from "./core/input.js";
import { Osd } from "./render/osd.js";
import { Pipeline } from "./render/pipeline.js";
import { Game } from "./game/game.js";
import { AudioEngine } from "./audio/engine.js";
import { devLevel } from "./world/devlevel.js";

const $ = (s) => document.querySelector(s);
const params = new URLSearchParams(location.search);
const screens = ["loading", "menu", "pause", "end", "error"];
const show = (id) => {
  document.body.classList.toggle("playing", id == null);
  screens.forEach((s) => ($(`#${s}`).hidden = s !== id));
};

const DEFAULTS = { sensitivity: 1, adsSensitivity: 0.7, volume: 1, fovH: 115, quality: "auto", mask: true, blur: true, stabilized: false, muteRinging: false, invertY: false, difficulty: "normal", mode: "day", mission: "raid", evidenceDifficulty: "quiet" };
const settings = { ...DEFAULTS };
try { Object.assign(settings, JSON.parse(localStorage.getItem("bodycam2") ?? "{}")); } catch { /* ohne Speicher */ }
const save = () => { try { localStorage.setItem("bodycam2", JSON.stringify(settings)); } catch { /* privat */ } };

function fail(message) {
  $("#error-text").textContent = message;
  show("error");
}
$("#retry-low").onclick = () => { settings.quality = "low"; save(); location.reload(); };

async function boot() {
  const canvas = $("#game");
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: "high-performance", stencil: false });
  } catch {
    return fail("This browser does not support WebGL2.");
  }
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setPixelRatio(1);

  const input = new Input(canvas);
  const osd = new Osd($("#captions"));
  const pipeline = new Pipeline(renderer, osd);
  const version = window.__ASSET_VERSION__ ?? "";
  const assets = new Assets("./assets/", version);
  const audio = new AudioEngine({ baseUrl: "./assets/audio/" });
  // Zuerst ein Klang je Gruppe. Die Varianten laden ab dem ersten Bild im Hintergrund.
  let audioReady, continueAudio;
  const firstFrame = new Promise((resolve) => { continueAudio = resolve; });
  function primeAudio() {
    return new Promise((resolve) => {
      audio.load(null, () => { resolve(); return firstFrame; })
        .catch((e) => console.warn("Audio", e)).finally(resolve);
    });
  }

  let game = null;
  let loadedMode = null;
  let paused = false;
  let autoLevel = input.touch ? 1 : 2; // 0 niedrig, 1 mittel, 2 hoch
  const LEVELS = ["low", "medium", "high"];

  function quality() { return settings.quality === "auto" ? LEVELS[autoLevel] : settings.quality; }
  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, quality() === "high" ? 1.5 : 1.25);
    // höchstens ~2,6 Megapixel rechnen, das Bild ist ohnehin weich
    const cap = Math.min(1, Math.sqrt(2.6e6 / (innerWidth * innerHeight * dpr * dpr)));
    const w = Math.round(innerWidth * dpr * cap), h = Math.round(innerHeight * dpr * cap);
    renderer.setSize(w, h, false);
    osd.resize(w, h);
    pipeline.resize(w, h);
    game?.resize(w, h);
  }
  // quadratisch, damit der Regler nach Gehör gleichmäßig wirkt (50 % ≈ halb so laut)
  const loudness = () => settings.volume ** 2;
  function applySettings(key) {
    if (!key || key === "volume") audio.setMasterVolume(loudness());
    if (!key || key === "muteRinging") audio.setRingingEnabled(!settings.muteRinging);
    pipeline.matFinal.uniforms.uMask.value = settings.mask ? 1 : 0;
    pipeline.blurEnabled = settings.blur;
    if (!key || key === "quality") {
      pipeline.setQuality(quality());
      resize();
    }
  }

  // Menü-Felder. Die Lautstärke steht im Haupt- und im Pausenmenü, beide laufen synchron
  const fields = [...document.querySelectorAll("[data-set]")];
  const sync = (el) => {
    const key = el.dataset.set;
    if (el.type === "checkbox") el.checked = !!settings[key]; else el.value = settings[key];
    const out = el.parentElement.querySelector("output");
    if (out) out.textContent = key === "fovH" ? `${el.value}°` : key === "volume" ? `${Math.round(el.value * 100)}%` : Number(el.value).toFixed(2);
  };
  for (const el of fields) {
    const key = el.dataset.set;
    sync(el);
    el.addEventListener("input", () => {
      settings[key] = el.type === "checkbox" ? el.checked : el.type === "range" ? +el.value : el.value;
      fields.filter((f) => f.dataset.set === key).forEach(sync);
      save(); applySettings(key);
    });
  }
  // Die Fotomission merkt sich ihre eigene Belegung. Ein leerer Einsatz
  // darf beim Wechsel zur regulären Runde keinen Sofortsieg auslösen.
  const allowed = (v, keys, fallback) => keys.includes(v) ? v : fallback;
  settings.mode = allowed(settings.mode, ["day", "night"], "day");
  settings.mission = params.has("devlevel") ? "raid" : allowed(settings.mission, ["raid", "evidence"], "raid");
  settings.raidDifficulty = allowed(settings.raidDifficulty ?? settings.difficulty, ["normal", "hard"], "normal");
  settings.evidenceDifficulty = allowed(settings.evidenceDifficulty, ["quiet", "normal", "hard"], "quiet");
  if (params.has("devlevel")) $("#missions").hidden = true;
  function refreshSetup() {
    const evidence = settings.mission === "evidence";
    settings.difficulty = settings[settings.mission + "Difficulty"];
    const quiet = evidence && settings.difficulty === "quiet";
    $("#quiet-choice").hidden = !evidence;
    for (const el of document.querySelectorAll(".screen input[type=radio]")) el.checked = el.value === settings[el.name];
    const control = input.touch ? "Tap PHOTO" : quiet ? "Click or press G" : "Press G";
    $("#briefing").textContent = evidence
      ? control + " to record two clues. Start at the fireplace and return to the front porch."
      : "Secure the house. Some of the occupants are hiding inside.";
    $("#start").textContent = evidence ? "Start Last Train" : "Start mission";
    $("#touch").classList.toggle("quiet", quiet);
    $("#touch .photo").hidden = !evidence;
  }
  refreshSetup();
  for (const r of document.querySelectorAll(".screen input[type=radio]")) {
    r.addEventListener("change", () => {
      settings[r.name === "difficulty" ? settings.mission + "Difficulty" : r.name] = r.value;
      refreshSetup();
      save();
    });
  }
  applySettings();
  addEventListener("resize", resize);

  if (input.touch) { $("#touch").hidden = false; input.bindTouch($("#touch")); }

  async function loadGame(mode) {
    if (game && loadedMode === mode) return;
    if (params.has("devlevel")) {
      const { level, gltf } = devLevel();
      assets.cache.set("level/level.json", Promise.resolve(level));
      assets.cache.set("level/level.glb", Promise.resolve(gltf));
    }
    show("loading");
    $("#load-text").textContent = "Loading the house …";

    if (game) { game.dispose(); game = null; loadedMode = null; }
    const next = new Game({ renderer, pipeline, osd, input, assets, audio, settings, onEnd });
    await next.load(mode, async () => {
      $("#load-text").textContent = "Preparing reflections …";
      // Vor dem ersten aufwändigen Rendern den neuen Status zeichnen lassen.
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    });
    game = next;
    loadedMode = mode;
    window.__bodycam.game = game;
    resize();
  }

  let starting = false;
  async function startMission(retry = false) {
    if (starting) return;
    starting = true;
    window.__ready = false;
    input.enabled = false;
    input.releaseAll();
    try {
      audio.resume();
      audioReady ??= primeAudio();
      // Die Maussperre muss direkt aus dem Klick angefordert werden, erteilt wird sie erst etwas später
      const lock = params.has("auto") ? null : input.requestLock();
      await loadGame(settings.mode);
      $("#load-text").textContent = "Connecting audio …";
      await Promise.race([audioReady, new Promise((r) => setTimeout(r, 1200))]);
      audio.setMasterVolume(loudness());
      $("#load-text").textContent = "Starting camera …";
      $("#finder").hidden = true;
      $("#frames").replaceChildren();
      $("#inspect img").removeAttribute("src");
      $("#save-frame").removeAttribute("href");
      game.start(retry);
      // Shader vorab übersetzen, damit der erste Schuss nicht ruckelt
      renderer.compile(game.scene, game.camera);
      renderer.compile(game.viewmodel.scene, game.viewmodel.camera);
      if (lock) {
        await lock;
        if (!input.locked && !input.dragLook && !input.touch) await new Promise((r) => setTimeout(r, 250));
      }
      input.releaseAll();
      input.enabled = true;
      paused = false;
      show(null);
      last = performance.now();
      if (document.hidden || (lock && !input.locked && !input.dragLook && !input.touch)) pause();
      window.__ready = true;
    } catch (e) {
      input.exitLock();
      paused = true;
      audio.stopAll();
      console.error(e);
      fail(`Something went wrong while loading: ${e.message}`);
    } finally {
      starting = false;
    }
  }

  function pause() {
    if (!game || game.state === "ended" || paused) return;
    paused = true;
    input.releaseAll();
    input.enabled = false;
    audio.suspend?.();
    $("#objective").hidden = !game.evidence;
    if (game.evidence) {
      $("#objective").textContent = game.evidence.captures.length + " / 2   ·   " + game.evidence.goal;
    }
    show("pause");
  }
  function resume() {
    paused = false;
    show(null);
    input.enabled = true;
    input.requestLock();
    audio.resume?.();
    last = performance.now();
  }
  function toMenu() {
    paused = false;
    if (game) {
      game.state = "ready";
      game.evidence = null;
      if (game.stats) game.stats.evidence = null;
    }
    $("#frames").replaceChildren();
    $("#inspect img").removeAttribute("src");
    $("#save-frame").removeAttribute("href");
    input.releaseAll();
    input.enabled = false;
    input.exitLock();
    audio.stopAll?.();
    show("menu");
  }
  function onEnd(won, stats) {
    input.releaseAll();
    input.exitLock();
    input.enabled = false;
    const frames = stats.evidence;
    const time = Math.floor(stats.time / 60) + ":" + String(Math.floor(stats.time % 60)).padStart(2, "0");
    const acc = stats.shots ? Math.round((stats.hits / stats.shots) * 100) : 0;
    $("#end-title").textContent = won ? (frames ? "Evidence secured" : "Building secured") : "Cam disconnected";
    $("#end-sub").textContent = frames
      ? (won ? "Last Train   /   Both frames received. Select a frame to inspect or save it." : "Last Train   /   The recording ends here.")
      : (won ? "All armed suspects are down." : "The recording ends here.");
    const entries = frames
      ? [["Time", time], ["Saved frames", frames.length + " / 2"]]
      : [["Time", time], ["Suspects down", stats.kills + " / " + stats.total], ["Shots fired", stats.shots], ["Accuracy", acc + "%"], ["Headshots", stats.heads]];
    $("#end-stats").innerHTML = entries.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("");
    $("#again").hidden = !!frames && !stats.total;
    $("#retry").textContent = frames && !stats.total ? "Replay Last Train" : "Retry same setup";
    $("#frames").hidden = !frames?.length;
    $("#frames").replaceChildren();
    for (const frame of frames ?? []) {
      const button = document.createElement("button"), img = new Image(), caption = document.createElement("span");
      img.src = frame.image; img.alt = frame.title;
      caption.textContent = frame.title + "  /  " + frame.stamp;
      button.append(img, caption);
      button.onclick = () => {
        $("#inspect img").src = frame.image;
        $("#inspect img").alt = frame.title;
        $("#frame-title").textContent = caption.textContent;
        $("#save-frame").href = frame.image;
        $("#save-frame").download = "House-17-" + frame.id + "-" + frame.stamp.replaceAll(":", "") + ".jpg";
        $("#inspect").showModal();
      };
      $("#frames").append(button);
    }
    $("#end").scrollTop = 0;
    show("end");
  }

  input.onLockChange = (locked) => {
    if (starting) return;
    if (!locked && game && game.state === "play" && !paused) pause();
    else if (locked && paused && game?.state === "play") resume(); // Sperre kam erst nach dem Pausieren an
  };
  addEventListener("keydown", (e) => {
    if (e.code !== "Escape" || !game) return;
    if (game.state === "play" && !paused && !input.locked) pause();
  });
  document.addEventListener("visibilitychange", () => { if (document.hidden && game?.state === "play" && !paused) pause(); });
  $("#start").onclick = $("#again").onclick = () => startMission();
  $("#restart").onclick = $("#retry").onclick = () => startMission(true);
  $("#resume").onclick = resume;
  $("#quit").onclick = toMenu;
  $("#end-quit").onclick = toMenu;
  $("#inspect button").onclick = () => $("#inspect").close();
  $("#touch-pause").onclick = pause;

  let last = performance.now();
  let acc = 0, frames = 0, good = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const raw = (now - last) / 1000;
    last = now;
    const dt = Math.min(raw, 1 / 20);
    if (!game || starting || paused || dt <= 0 || (game.state !== "play" && game.state !== "dead")) return;
    game.update(dt);
    osd.update(dt, { visible: true });
    game.render(dt);
    input.endFrame();
    if (continueAudio) { continueAudio(); continueAudio = null; }
    if (game.state === "ended") return;
    // Auflösung/Effekte an die Maschine anpassen
    if (settings.quality === "auto" && raw < 0.25) {
      acc += raw; frames++;
      if (acc > 2.5) {
        const avg = acc / frames;
        acc = 0; frames = 0;
        if (avg > 1 / 42 && autoLevel > 0) { autoLevel--; good = 0; pipeline.setQuality(quality()); resize(); }
        else if (avg < 1 / 58 && autoLevel < 2 && ++good > 5) { autoLevel++; good = 0; pipeline.setQuality(quality()); resize(); }
      }
    }
  }
  requestAnimationFrame(frame);

  window.__bodycam = { renderer, pipeline, input, audio, settings, get game() { return this._game; }, set game(g) { this._game = g; }, startMission };

  show("menu");
  // Testhilfe: ?auto=day|night startet ohne Klick
  if (params.has("auto")) {
    settings.mode = params.get("auto") === "night" ? "night" : "day";
    if (params.has("quality")) settings.quality = params.get("quality");
    applySettings();
    startMission();
  }
}

boot().catch((e) => { console.error(e); fail(e.message); });
