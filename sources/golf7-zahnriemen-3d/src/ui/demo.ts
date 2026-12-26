/**
 * Development page for the UI (ui-demo.html): the real interface on top of a drawn stand-in for the
 * 3D view, driven by a tiny fake game. Not part of the shipped game.
 *
 * URL parameters:
 *   screen=loading|title|play|finished   mode=guide|exam   data=full|sample   resume=1
 *   step=<index>  done=<finished tasks in that step>  handled=<n>  tool=<id>|right
 *   minigame=hold|torque|torqueAngle|angle|crank|tension|choice
 *   marker=on|off|none   drawer=1   menu=1   sheet=full|peek   toast=1   hover=1
 */
import { createSound } from '../audio';
import { PROCEDURE } from '../content/procedure';
import { SAMPLE_PARTS, SAMPLE_PROCEDURE } from '../core/sample';
import type { GameMode, GameView, MinigameSpec, Step, Task, UiCallbacks } from '../core/types';
import { createUiWith } from './index';

// ---------------------------------------------------------------- fake game

const params = new URLSearchParams(location.search);
const procedure = params.get('data') === 'sample' ? SAMPLE_PROCEDURE : PROCEDURE;
const app = document.getElementById('app')!;
const canvas = document.createElement('canvas');
canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none';
app.append(canvas);

const labels = new Map(SAMPLE_PARTS.map((p) => [p.id, p.label]));
const sound = createSound();
const done = new Set<string>();
const handled = new Set<string>();
const log: number[] = [];
let crankShown = 0;

const view: GameView & { done: Set<string>; handled: Set<string> } = {
  screen: (params.get('screen') as GameView['screen']) ?? (params.has('minigame') ? 'play' : 'title'),
  mode: (params.get('mode') as GameMode) ?? 'guide',
  stepIndex: Math.min(procedure.steps.length - 1, Number(params.get('step') ?? (params.get('data') === 'sample' ? 0 : 19))),
  done,
  activeTaskId: null,
  handled,
  tool: 'hand',
  recommendedTool: null,
  hover: null,
  elapsed: 754,
  mistakes: params.get('mode') === 'exam' || params.get('screen') === 'finished' ? 3 : 0,
  accuracy: 91,
  xray: false,
  muted: false,
  camera: 'timing',
  canResume: params.get('resume') === '1',
};

const ui = createUiWith(app, procedure, callbacks(), { partLabel: (id) => labels.get(id) });

const step = (): Step => procedure.steps[view.stepIndex];
const activeTask = (): Task | undefined => step().tasks.find((task) => task.id === view.activeTaskId);

function render(): void {
  const task = step().tasks.find((candidate) => !done.has(candidate.id));
  view.activeTaskId = task?.id ?? null;
  view.recommendedTool = view.mode === 'guide' && task ? task.tool : null;
  ui.render({ ...view, done: new Set(done), handled: new Set(handled) });
}

function goto(index: number): void {
  view.stepIndex = index;
  done.clear();
  handled.clear();
  procedure.steps.slice(0, index).forEach((s) => s.tasks.forEach((task) => done.add(task.id)));
  view.screen = 'play';
}

function finishTarget(): void {
  const task = activeTask();
  if (!task) return;
  const next = task.targets.find((id) => !handled.has(id));
  if (next) handled.add(next);
  if (task.targets.every((id) => handled.has(id))) {
    done.add(task.id);
    handled.clear();
    ui.toast(`Erledigt: ${task.label}`, 'success');
    sound.play('success');
    if (step().tasks.every((s) => done.has(s.id))) {
      if (view.stepIndex === procedure.steps.length - 1) view.screen = 'finished';
      else view.stepIndex++;
    }
  }
  render();
}

async function runMinigame(spec: MinigameSpec): Promise<void> {
  log.length = 0;
  const result = await ui.minigame(spec, {
    progress: (value) => {
      log.push(value);
      crankShown = value;
    },
  });
  (window as unknown as { __result: unknown }).__result = result;
}

async function interact(): Promise<void> {
  const task = activeTask();
  if (!task) return;
  if (view.mode === 'guide' && view.tool !== task.tool) {
    view.mistakes++;
    sound.play('error');
    ui.toast(`Dafür brauchst du: ${procedure.tools.find((tool) => tool.id === task.tool)?.name}`, 'warn');
    render();
    return;
  }
  const i = task.interaction;
  if (i.type === 'click' || i.type === 'route') {
    sound.play('ratchet');
    finishTarget();
    return;
  }
  const spec = { ...i, title: task.label } as MinigameSpec;
  const result = await ui.minigame(spec, { progress: (value) => (crankShown = value) });
  if (result.completed) finishTarget();
}

function callbacks(): UiCallbacks {
  return {
    start(mode) {
      view.mode = mode;
      goto(0);
      view.elapsed = 0;
      view.mistakes = 0;
      render();
    },
    resume() {
      view.screen = 'play';
      render();
    },
    restart() {
      view.screen = 'title';
      view.canResume = false;
      render();
    },
    selectTool(tool) {
      view.tool = tool;
      sound.play('click');
      render();
    },
    focusTarget() {
      ui.toast('Die Kamera fliegt zum nächsten Teil.', 'info');
    },
    skip() {
      if (view.mode === 'exam') view.mistakes++;
      finishTarget();
    },
    camera(preset) {
      view.camera = preset;
      render();
    },
    toggleXray() {
      view.xray = !view.xray;
      render();
    },
    toggleMute() {
      view.muted = !view.muted;
      sound.setMuted(view.muted);
      render();
    },
    jumpToStep(index) {
      goto(index);
      render();
    },
  };
}

// ---------------------------------------------------------------- stand-in for the 3D view

const context = canvas.getContext('2d')!;
let target = { x: 0, y: 0 };

function draw(): void {
  const ratio = Math.min(devicePixelRatio, 2);
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
  }
  const c = context;
  c.setTransform(ratio, 0, 0, ratio, 0, 0);
  const wall = c.createLinearGradient(0, 0, 0, h);
  wall.addColorStop(0, '#39424f');
  wall.addColorStop(0.62, '#5b6471');
  wall.addColorStop(0.621, '#4a4e55');
  wall.addColorStop(1, '#2d3036');
  c.fillStyle = wall;
  c.fillRect(0, 0, w, h);

  // Frame the "engine" in whatever the panels leave free, as the real camera does.
  const inset = ui.insets();
  const fw = Math.max(80, w - inset.left - inset.right);
  const fh = Math.max(80, h - inset.top - inset.bottom);
  const cx = inset.left + fw / 2;
  const cy = inset.top + fh / 2;
  const s = Math.min(fw, fh) / 420;

  c.save();
  c.translate(cx, cy);
  c.scale(s, s);
  // wing and bay
  c.fillStyle = '#2b5c8f';
  c.beginPath();
  c.roundRect(-250, -190, 500, 380, 46);
  c.fill();
  c.fillStyle = '#1b222c';
  c.beginPath();
  c.roundRect(-200, -165, 400, 330, 30);
  c.fill();
  c.fillStyle = '#8d939b';
  c.fillRect(-150, -140, 300, 280);
  const wheels: [number, number, number][] = [
    [0, 80, 56],
    [-75, -75, 46],
    [80, -60, 34],
  ];
  c.strokeStyle = '#15171a';
  c.lineWidth = 17;
  c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(-54, 86);
  c.lineTo(-121, -78);
  c.arc(-75, -75, 46, Math.PI, Math.PI * 1.55);
  c.lineTo(90, -93);
  c.arc(80, -60, 34, -Math.PI * 0.42, Math.PI * 0.15);
  c.lineTo(53, 96);
  c.arc(0, 80, 56, 0.3, Math.PI - 0.1);
  c.stroke();
  wheels.forEach(([x, y, r], index) => {
    c.save();
    c.translate(x, y);
    c.rotate(((index ? crankShown / 2 : crankShown) * Math.PI) / 180);
    c.fillStyle = '#c3c9d1';
    c.beginPath();
    c.arc(0, 0, r - 8, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#5c636d';
    for (let i = 0; i < 4; i++) {
      c.beginPath();
      c.arc(Math.cos(i * 1.571) * r * 0.45, Math.sin(i * 1.571) * r * 0.45, r * 0.13, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = '#e8a321';
    c.fillRect(-4, -r + 9, 8, 14);
    c.restore();
  });
  c.restore();
  target = { x: cx, y: cy + 80 * s };
}

function frame(): void {
  draw();
  const marker = params.get('marker') ?? 'on';
  if (marker === 'none' || view.mode === 'exam') ui.setMarker(null);
  else if (marker === 'off') ui.setMarker({ x: -400, y: canvas.clientHeight * 0.7, onScreen: false });
  else ui.setMarker({ ...target, onScreen: true });
  requestAnimationFrame(frame);
}

canvas.addEventListener('click', () => void interact());

// ---------------------------------------------------------------- initial state from the URL

const startScreen = view.screen;
goto(view.stepIndex);
view.screen = startScreen;
step()
  .tasks.slice(0, Number(params.get('done') ?? 0))
  .forEach((task) => done.add(task.id));
render();
const first = activeTask();
if (first) {
  first.targets.slice(0, Number(params.get('handled') ?? 0)).forEach((id) => handled.add(id));
  const tool = params.get('tool');
  view.tool = tool === 'right' ? first.tool : (tool ?? view.tool);
}
render();

window.setInterval(() => {
  if (view.screen !== 'play') return;
  view.elapsed += 1;
  render();
}, 1000);

const MINIGAMES: Record<string, MinigameSpec> = {
  hold: { type: 'hold', seconds: 3, label: 'Riemenlauf beobachten', title: 'Probelauf' },
  torque: { type: 'torque', nm: 20, title: 'Spannrolle anziehen' },
  torqueAngle: { type: 'torque', nm: 20, degrees: 45, title: 'Spannrolle anziehen' },
  angle: { type: 'angle', degrees: 90, title: 'Dämpferschraube weiterdrehen' },
  crank: { type: 'crank', turns: 2, title: 'Motor von Hand durchdrehen' },
  tension: { type: 'tension', title: 'Zahnriemen spannen' },
  choice: {
    type: 'choice',
    title: 'Wissens-Check',
    question: 'Du merkst beim Durchdrehen plötzlich einen harten Widerstand. Was tust du?',
    options: [
      'Mit mehr Kraft darüber hinwegdrehen',
      'Sofort aufhören und die Steuerzeiten prüfen',
      'Kurz den Anlasser betätigen',
    ],
    correct: 1,
    explain: 'Ein harter Anschlag kann bedeuten, dass ein Ventil am Kolben anliegt. Nie mit Gewalt weiterdrehen.',
  },
};

frame();

const spec = MINIGAMES[params.get('minigame') ?? ''];
if (spec) void runMinigame(spec);
const clickOn = (selector: string): void => document.querySelector<HTMLElement>(selector)?.click();
if (params.has('drawer')) clickOn(view.screen === 'play' ? '.g7-progress' : '[data-id="steps"], [data-id="practise"]');
if (params.has('menu')) clickOn('.g7-top-actions button:last-child');
if (params.get('sheet') === 'full') clickOn('.g7-details-btn');
if (params.get('sheet') === 'peek') clickOn('.g7-min');
if (params.has('toast')) {
  ui.toast('Erledigt: Abdeckung abnehmen', 'success');
  ui.toast('Erst die Schrauben lösen, dann kann die Abdeckung ab.', 'warn');
}
if (params.has('hover')) {
  view.hover = { label: 'Spannrolle', detail: 'Zum Auswählen klicken', x: canvas.clientWidth * 0.55, y: canvas.clientHeight * 0.45 };
  render();
}

Object.assign(window, { __demo: { ui, view, log, runMinigame, MINIGAMES, render, result: () => (window as unknown as { __result?: unknown }).__result } });
window.__ready = true;
