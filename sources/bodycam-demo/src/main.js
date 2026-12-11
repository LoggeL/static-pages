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
const show = (id) => screens.forEach((s) => ($(`#${s}`).hidden = s !== id));

const DEFAULTS = { sensitivity: 1, adsSensitivity: 0.7, volume: 1, fovH: 115, quality: "auto", mask: true, blur: true, invertY: false, difficulty: "normal", mode: "day" };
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
  const osd = new Osd();
  const pipeline = new Pipeline(renderer, osd);
  const version = window.__ASSET_VERSION__ ?? "";
  const assets = new Assets("./assets/", version, (p) => ($("#load-bar").style.width = `${Math.round(p * 100)}%`));
  if (params.has("devlevel")) {
    const { level, gltf } = devLevel();
    assets.cache.set("level/level.json", Promise.resolve(level));
    assets.cache.set("level/level.glb", Promise.resolve(gltf));
  }
  const audio = new AudioEngine({ baseUrl: "./assets/audio/" });
  let audioLoaded = null;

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
    pipeline.resize(w, h);
    game?.resize(w, h);
  }
  // quadratisch, damit der Regler nach Gehör gleichmäßig wirkt (50 % ≈ halb so laut)
  const loudness = () => settings.volume ** 2;
  function applySettings() {
    pipeline.matFinal.uniforms.uMask.value = settings.mask ? 1 : 0;
    pipeline.blurEnabled = settings.blur;
    audio.setMasterVolume(loudness());
    if (pipeline.quality !== undefined) pipeline.setQuality(quality());
    resize();
  }

  // Menü-Felder; die Lautstärke steht im Haupt- und im Pausenmenü, beide laufen synchron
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
      save(); applySettings();
    });
  }
  for (const name of ["mode", "difficulty"]) {
    const el = document.querySelector(`input[name=${name}][value="${settings[name]}"]`);
    if (el) el.checked = true;
    document.querySelectorAll(`input[name=${name}]`).forEach((r) => r.addEventListener("change", () => { settings[name] = r.value; save(); }));
  }
  applySettings();
  addEventListener("resize", resize);

  if (input.touch) { $("#touch").hidden = false; input.bindTouch($("#touch")); }

  async function loadGame(mode) {
    if (game && loadedMode === mode) return;
    show("loading");
    $("#load-text").textContent = "Loading the house …";
    $("#load-bar").style.width = "0%";
    if (game) { game.dispose(); game = null; loadedMode = null; }
    const next = new Game({ renderer, pipeline, osd, input, assets, audio, settings, onEnd });
    await next.load(mode);
    game = next;
    loadedMode = mode;
    window.__bodycam.game = game;
    resize();
  }

  async function startMission() {
    try {
      audio.resume?.();
      audioLoaded ??= Promise.resolve(audio.load?.(() => {})).catch((e) => console.warn("Ton", e));
      input.enabled = true;
      // Die Maussperre muss direkt aus dem Klick angefordert werden, erteilt wird sie erst etwas später
      const lock = params.has("auto") ? null : input.requestLock();
      await loadGame(settings.mode);
      await Promise.race([audioLoaded, new Promise((r) => setTimeout(r, 6000))]);
      audio.setMasterVolume(loudness());
      show(null);
      paused = false;
      game.start();
      // Shader vorab übersetzen, damit der erste Schuss nicht ruckelt
      renderer.compile(game.scene, game.camera);
      renderer.compile(game.viewmodel.scene, game.viewmodel.camera);
      if (lock) {
        await lock;
        if (!input.locked && !input.dragLook && !input.touch) await new Promise((r) => setTimeout(r, 250));
        if (!input.locked && !input.dragLook && !input.touch) pause();
      }
      window.__ready = true;
    } catch (e) {
      console.error(e);
      fail(`Something went wrong while loading: ${e.message}`);
    }
  }

  function pause() {
    if (!game || game.state === "ended" || paused) return;
    paused = true;
    input.releaseAll();
    input.enabled = false;
    audio.suspend?.();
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
    if (game) game.state = "ready";
    input.enabled = false;
    input.exitLock();
    audio.stopAll?.();
    show("menu");
  }
  function onEnd(won, stats) {
    input.exitLock();
    input.enabled = false;
    $("#end-title").textContent = won ? "Building secured" : "Cam disconnected";
    $("#end-sub").textContent = won ? "All armed suspects are down." : "The recording ends here.";
    const acc = stats.shots ? Math.round((stats.hits / stats.shots) * 100) : 0;
    const time = `${Math.floor(stats.time / 60)}:${String(Math.floor(stats.time % 60)).padStart(2, "0")}`;
    $("#end-stats").innerHTML = [["Time", time], ["Suspects down", `${stats.kills} / ${stats.total}`], ["Shots fired", stats.shots], ["Accuracy", `${acc}%`], ["Headshots", stats.heads]]
      .map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("");
    show("end");
  }

  input.onLockChange = (locked) => {
    if (!locked && game && game.state === "play" && !paused) pause();
    else if (locked && paused && game?.state === "play") resume(); // Sperre kam erst nach dem Pausieren an
  };
  addEventListener("keydown", (e) => {
    if (e.code !== "Escape" || !game) return;
    if (game.state === "play" && !paused && !input.locked) pause();
  });
  document.addEventListener("visibilitychange", () => { if (document.hidden && game?.state === "play" && !paused) pause(); });
  $("#start").onclick = startMission;
  $("#again").onclick = startMission;
  $("#restart").onclick = startMission;
  $("#resume").onclick = resume;
  $("#quit").onclick = toMenu;
  $("#end-quit").onclick = toMenu;
  $("#touch-pause").onclick = pause;

  let last = performance.now();
  let acc = 0, frames = 0, good = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const raw = (now - last) / 1000;
    last = now;
    const dt = Math.min(raw, 1 / 20);
    if (!game || paused || dt <= 0 || (game.state !== "play" && game.state !== "dead" && game.state !== "ended")) return;
    if (game.state !== "ended") game.update(dt);
    osd.update(dt, { visible: true });
    game.render(dt);
    input.endFrame();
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
