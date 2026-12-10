// Der Mond ist die Spielfigur: folgt dem Zeiger mit etwas Trägheit und wirkt je Werkzeug auf das Wasser.
import { CX, CY, MOON_MIN_R, MOON_MAX_R, MOON_RADIUS, CLOUD_MAX } from '../config.js';

export const TOOLS = ['tide', 'cloud', 'frost'];

const MAX_SPEED = 85; // Zellen/s – schnell genug zum Schleudern, langsam genug für eine stabile Simulation
const FOLLOW = 11; // Federhärte (kritisch gedämpft)
const CARRY_RADIUS = 12; // so wird die getragene Kugel gemessen
const CARRY_FROM = 150; // ab so vielen Partikeln zählt es als Last
const CARRY_SPAN = 550;
const CARRY_SPEED = 50; // Zellen/s mit voller Kugel: bis hierhin reißt sie nicht ab
const CARRY_LIFT = 11; // zusätzliche Flughöhe über Bergen
const CARRY_ARC = 0.55; // höchstens so weit (rad) wird quer vorausgezielt
const ABSORB_PER_STEP = 10;
const RAIN_PER_STEP = 8;
const FROST_SECONDS = 2.6; // so lange reicht eine volle Frostladung
const FROST_REFILL = 9; // Sekunden von leer bis voll

export class Moon {
  constructor(tools = ['tide']) {
    this.tools = tools;
    this.tool = tools[0];
    this.x = CX;
    this.y = CY - 62;
    this.vx = 0;
    this.vy = 0;
    this.action = 0;
    this.power = 0;
    this.radius = MOON_RADIUS;
    this.cloud = 0;
    this.cloudMax = CLOUD_MAX;
    this.frost = 1;
    this._frostEvent = 0;
    this._rainEvent = 0;
  }

  selectTool(tool) {
    if (!this.tools.includes(tool) || tool === this.tool) return false;
    this.tool = tool;
    this.power = 0;
    return true;
  }

  nextTool(direction = 1) {
    const i = this.tools.indexOf(this.tool);
    return this.selectTool(this.tools[(i + direction + this.tools.length) % this.tools.length]);
  }

  // Wie schwer trägt der Mond gerade? 0 = leer, 1 = eine volle Wasserkugel.
  _load(sim) {
    if (this.tool !== 'tide' || this.action !== 1) return 0;
    const n = sim.countInCircle(this.x, this.y, CARRY_RADIUS);
    return Math.max(0, Math.min(1, (n - CARRY_FROM) / CARRY_SPAN));
  }

  // control: { tx, ty, primary, secondary }
  update(control, { sim, terrain, emit }, dt) {
    this._follow(control, terrain, dt, this._load(sim));

    const action = control.primary ? 1 : control.secondary ? -1 : 0;
    if (action !== this.action) this.power = 0;
    this.action = action;
    this.power = action ? Math.min(1, this.power + dt / 0.18) : 0;

    let force = 0;
    let freezing = false;
    if (this.tool === 'tide') {
      force = action * this.power;
    } else if (this.tool === 'cloud') {
      if (action === 1) force = this._absorb(sim, emit, dt);
      else if (action === -1) this._rain(sim, emit, dt);
    } else if (this.tool === 'frost') {
      if (action === 1 && this.frost > 0.02) {
        freezing = true;
        const n = sim.freeze(this.x, this.y, this.radius * 0.42);
        // Energie wird nur verbraucht, wenn der Frost aktiv wirkt.
        this.frost = Math.max(0, this.frost - dt / FROST_SECONDS);
        this._frostEvent -= dt;
        if (n > 0 && this._frostEvent <= 0) {
          emit('freeze', { x: this.x, y: this.y });
          this._frostEvent = 0.25;
        }
      } else if (action === -1) {
        const n = sim.melt(this.x, this.y, this.radius * 0.55);
        if (n > 0) emit('melt', { x: this.x, y: this.y });
      }
    }
    if (!freezing) this.frost = Math.min(1, this.frost + dt / FROST_REFILL);

    sim.setMoon({ x: this.x, y: this.y, vx: this.vx, vy: this.vy, force, radius: this.radius });
  }

  // load > 0: Der Mond trägt eine Kugel. Dann wird er träger (schnelle Mausstriche reißen sie sonst ab),
  // wandert rund um den Planeten statt quer hindurch und steigt unterwegs über die Berge, damit nichts abstreift.
  _follow(control, terrain, dt, load) {
    let dx = control.tx - CX;
    let dy = control.ty - CY;
    let r = Math.hypot(dx, dy) || 1;
    let angle = Math.atan2(dy, dx);
    const here = Math.atan2(this.y - CY, this.x - CX);
    const turn = Math.atan2(Math.sin(angle - here), Math.cos(angle - here));
    let minHeight = terrain.surfaceR(angle) + 3;
    if (load > 0) {
      if (Math.abs(turn) > CARRY_ARC) angle = here + Math.sign(turn) * CARRY_ARC;
      // Wie weit ist es noch? Nur unterwegs hebt der Mond ab, am Ziel darf er wieder tief hinunter.
      const moving = Math.max(0, Math.min(1, (Math.abs(turn) * r - 4) / 12));
      if (moving > 0) {
        const side = Math.sign(turn);
        let top = terrain.surfaceR(angle);
        for (const off of [-0.08, 0, 0.09, 0.18]) {
          if (off * side < Math.abs(turn)) top = Math.max(top, terrain.surfaceR(here + side * off));
        }
        const lifted = Math.min(MOON_MAX_R - 6, top + 3 + CARRY_LIFT * load);
        minHeight = Math.max(minHeight, minHeight + (lifted - minHeight) * moving);
      }
    }
    const minR = Math.max(MOON_MIN_R, minHeight);
    const clamped = Math.max(minR, Math.min(MOON_MAX_R, r));
    const tx = CX + Math.cos(angle) * clamped;
    const ty = CY + Math.sin(angle) * clamped;

    this.vx += ((tx - this.x) * FOLLOW * FOLLOW - this.vx * 2 * FOLLOW) * dt;
    this.vy += ((ty - this.y) * FOLLOW * FOLLOW - this.vy * 2 * FOLLOW) * dt;
    const max = MAX_SPEED - (MAX_SPEED - CARRY_SPEED) * load;
    const speed = Math.hypot(this.vx, this.vy);
    if (speed > max) {
      this.vx *= max / speed;
      this.vy *= max / speed;
    }
    this.x += this.vx * dt;
    this.y += this.vy * dt;

    // Nie im Fels versinken, auch wenn die Feder eine Abkürzung durch einen Berg nimmt.
    dx = this.x - CX;
    dy = this.y - CY;
    r = Math.hypot(dx, dy) || 1;
    const floor = Math.max(MOON_MIN_R, terrain.surfaceR(Math.atan2(dy, dx)) + 2);
    if (r < floor) {
      const lift = Math.min(floor - r, 60 * dt);
      this.x += (dx / r) * lift;
      this.y += (dy / r) * lift;
    }
  }

  // Zieht Wasser sanft heran und nimmt auf, was nah genug ist. Gibt die Anziehungskraft zurück.
  _absorb(sim, emit, dt) {
    const room = this.cloudMax - this.cloud;
    if (room <= 0) return 0;
    const n = sim.removeInCircle(this.x, this.y, this.radius * 0.6, Math.min(ABSORB_PER_STEP, room));
    this.cloud += n;
    this._rainEvent -= dt;
    if (n > 0 && this._rainEvent <= 0) {
      emit('absorb', { x: this.x, y: this.y });
      this._rainEvent = 0.3;
    }
    return 0.55 * this.power;
  }

  _rain(sim, emit, dt) {
    if (this.cloud <= 0) return;
    const r = Math.hypot(this.x - CX, this.y - CY) || 1;
    const downX = (CX - this.x) / r;
    const downY = (CY - this.y) / r;
    let left = Math.min(RAIN_PER_STEP, this.cloud);
    while (left > 0) {
      const side = (Math.random() - 0.5) * 11;
      const depth = 1 + Math.random() * 2;
      const added = sim.addWater(
        this.x + downX * depth - downY * side,
        this.y + downY * depth + downX * side,
        downX * 16 + this.vx * 0.25,
        downY * 16 + this.vy * 0.25,
        Math.min(2, left),
        0.6,
      );
      if (!added) break;
      this.cloud -= added;
      left -= added;
    }
    this._rainEvent -= dt;
    if (this._rainEvent <= 0) {
      emit('rain', { x: this.x, y: this.y });
      this._rainEvent = 0.2;
    }
  }
}
