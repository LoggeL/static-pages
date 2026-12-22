import * as THREE from 'three';
import { DeckFight } from '../deckfight.js';
import { createPropMaterial } from '../render/material.js';
import { ROOM_NAMES } from '../ship/classes.js';
import { buildMarine, HIP } from '../ship/marine.js';
import { SIDES } from '../sim/shield.js';
import { BOARD, Boarding as Sim } from '../sim/boarding.js';
import { BoardingPanel, css, deckNo, metres, SquadLayer, WalkSight } from '../ui/boarding.js';
import { Walk } from '../walk.js';

const NB = '\u00a0', KEYROOMS = new Set(['bridge', 'cic', 'engine', 'reactor', 'magazine']);
const many = (n, one, more) => `${n} ${n === 1 ? one : more}`;

/** Boarding for the player: key L, the panel, messages, squads on the deck plans, damage control, shuttles stuck to hulls, the fight on foot. */
export class Boarding {
  constructor(game) {
    this.game = game; const ui = game.ui; ui.addStyle('boarding', css); this.panel = new BoardingPanel(ui.layer); this.layer = new SquadLayer(ui.hud.plan); ui.hud.plan.canvas.parentElement.style.position = 'relative'; this.t = 0; this.sight = new WalkSight(ui.layer); this.deck = null;
    const old = ui.on.room; ui.on.room = (id, act) => (act === 'bolt' || act === 'squad' ? this.act(id, act) : old(id, act)); addEventListener('resize', () => { this.panel.dirty = true; });
  }
  get sim() { return this.game.world?.boarding; }

  start() { new Sim(this.game.world); this.models(); this.deck = null; this.t = 0; this.views = new Map(); this.said = {}; this.board = null; }
  clear() { this.panel.set(null); this.sight.set(null); this.deck = this.ride = null; if (this.bolts) this.bolts.count = 0; this.board = null; this.views?.clear(); }

  // --- orders ---------------------------------------------------------------------------------------------------
  press(k) {
    const { game: G } = this; if (k === 'KeyB' && G.mode === 'ship' && !G.overlay) { if (this.ride) { this.ride = null; return true; } const s = this.aboard(); if (s) { this.enter(s); return true; } const p = this.shuttle(); if (!p) return false; this.ride = p; this.rideQ = p.quat.clone(); G.ui.message('Du sitzt in der Enterfähre', 'info'); return true; } if (k !== 'KeyL' || G.overlay || G.mode === 'spectate') return false; const P = G.player, t = G.mode === 'fighter' ? G.craftTarget : P.target, no = this.sim.check(P, t); G.audio.play('ui_click', { own: true });
    if (no) { G.ui.message(no.text, 'warn'); return true; }
    const { men } = this.sim.party(P), n = this.sim.launch(P, t); if (n) G.ui.message(`${many(n, 'Enterfähre', 'Enterfähren')} mit ${n * men} Marines auf ${t.name} gestartet`, 'info'); return true;
  }

  act(id, act) {
    const { game: G, sim } = this, P = G.player, r = P?.comp.rooms[id], say = (t, l = 'info') => G.ui.message(t, l); if (!r || r.lost) return;
    if (act === 'bolt') { const on = !P.bolts?.has(id); if (sim.lock(P, id, on)) say(on ? `${r.name}: Schotten verriegelt` : `${r.name}: Schotten wieder frei`); else say(`Höchstens ${BOARD.bolts} Räume lassen sich verriegeln`, 'warn'); }
    else { const o = sim.order(P, id); if (!o) say('Kein Trupp frei', 'warn'); else say(o.on ? `Trupp mit ${o.s.n} Marines geht zu ${r.name}` : `Trupp in ${r.name} handelt wieder selbst`); } this.t = 0;
  }

  // --- what happens ---------------------------------------------------------------------------------------------
  event(n, x) {
    const { game: G } = this, P = G.player, ui = G.ui, au = G.audio; if (!P) return; const deck = (s, r) => deckNo(s.cls, r.id), mine = (s) => s === P && !s.dead;
    const say = (k, text, lvl, gap = 6) => { const T = G.world.time; if ((this.said[k] ?? -99) + gap > T) return false; this.said[k] = T; ui.message(text, lvl); return true; };
    switch (n) {
      case 'board': au.play('board_launch', { pos: x.pod.pos, own: x.from === P }); if (mine(x.to)) { if (say('in', `${x.from.name} schickt Enterfähren`, 'crit', 20)) au.play('klaxon', { own: true }); } else if (x.from !== P && x.from.side !== P.side && x.to.side === P.side) say(`in${x.to.id}`, `${x.from.name} will ${x.to.name} entern`, 'warn', 20); break;
      case 'boardLost': if (!x.pod.men && x.pod.state === 'home') break; if (x.pod.from === P) ui.message('Enterfähre verloren', 'warn'); else if (mine(x.pod.target)) ui.message('Enterfähre abgeschossen', 'good'); break;
      case 'boardClamp': if (mine(x.ship)) { ui.message(`Enterfähre am Rumpf: ${x.room.name}, Deck ${deck(x.ship, x.room)}`, 'crit'); au.play('impact_big', { own: true, gain: .5 }); G.shake = Math.min(1, G.shake + .3); } else if (x.pod.from === P) say('cl', `Enterfähre sitzt am Rumpf von ${x.ship.name}`, 'info'); break;
      case 'boardBreach': au.play('board_breach', { pos: x.pod.pos, own: mine(x.ship) }); if (mine(x.ship)) { ui.message(`Eindringlinge an Bord: ${x.room.name}, Deck ${deck(x.ship, x.room)}`, 'crit'); say('how', 'Tab: Schotten verriegeln und Räume entlüften', 'info', 1e9); } break;
      case 'boardRoom': { if (!KEYROOMS.has(x.room.type)) break; const A = this.sim.on(x.ship), name = ROOM_NAMES[x.room.type]; if (mine(x.ship)) ui.message(x.side === P.side ? `${name} zurückerobert` : `${name} in der Hand der Eindringlinge`, x.side === P.side ? 'good' : 'crit'); else if (A && A.side === P.side && A.by === P) ui.message(x.side === P.side ? `${x.ship.name}: ${name} genommen` : `${x.ship.name}: ${name} wieder verloren`, x.side === P.side ? 'good' : 'warn'); break; }
      case 'repelled': if (mine(x.ship)) { ui.message('Alle Eindringlinge ausgeschaltet', 'good'); au.play('kill', { own: true }); } else if (x.side === P.side) ui.message(`Enterkommando auf ${x.ship.name} aufgerieben`, 'crit'); else ui.message(`${x.ship.name} hat die Eindringlinge besiegt`, 'good'); break;
      case 'captured': this.captured(x); break;
      default:
    }
  }

  captured({ ship, to, by }) {
    const { game: G } = this, P = G.player, name = `${ship.kindName || ship.cls.kind} ${ship.name}`; if (!ship.noncombat) G.score[to ? 'foesMax' : 'friendsMax']++;
    const shell = G.shells.get(ship), like = G.world.ships.find((s) => s !== ship && s.side === to && G.shells.get(s)); if (shell && like) shell.u.uTint.value = G.shells.get(like).u.uTint.value;
    if (to === 0) { G.ui.message(by && by !== P ? `${by.name} hat ${name} geentert` : `${name} gehört uns`, 'good'); G.audio.play(G.audio.defs?.captured ? 'captured' : 'kill', { own: true }); if ((!by || by === P) && G.walk?.ship !== ship) G.ui.message('Im Fadenkreuz: B bringt dich an Bord', 'info'); if (!P.target) P.target = G.world.nearestFoe(P, 1e6); if (G.craftTarget === ship) G.craftTarget = null; }
    else { G.ui.message(ship === P ? `${ship.name} ist in der Hand des Gegners` : `${name} wurde geentert`, 'crit'); G.audio.play('reactor_alarm', { own: true, gain: .6 }); if (ship === P && G.mode !== 'fighter') G.toSpectate(); }
  }

  // --- on foot --------------------------------------------------------------------------------------------------
  /** Which foreign ship key B leads to: the one our marines fight on, or a captured one in the crosshair. */
  aboard() {
    const { game: G, sim } = this, P = G.player; for (const [s, A] of sim.actions) if (!A.over && A.side === P.side && A.by === P && A.men(A.side) > 0) return s;
    G.camera.getWorldDirection(_a); for (const s of G.world.ships) if (s !== P && s.captured && s.side === P.side && !s.dead) { _b.copy(s.pos).sub(G.camera.position); const l = _b.length(); if (l < BOARD.range + 300 && _a.angleTo(_b) < Math.atan(s.radius / l) + .02) return s; } return null;
  }
  /** An own shuttle on its way to a target, for the ride along. */
  shuttle() { const { game: G, sim } = this; return G.world.craft.find((x) => x.pod && !x.gone && x.from === G.player && x.state === 'fly') || sim.docked.find((x) => x.from === G.player && x.men > 0) || null; }
  camera(C, dt) {
    const p = this.ride, { game: G } = this; if (!p) return false; if (G.mode !== 'ship' || G.player.dead || p.state === 'home' || p.state === 'lost' || p.done || p.target.dead) { this.ride = null; if (p.state === 'lost') G.ui.message('Die Fähre ist verloren. Du wurdest geborgen.', 'crit'); return false; }
    if (p.state === 'in') { this.ride = null; if (p.target.side !== G.player.side) this.enter(p.target, p.target.comp.rooms[p.entry.room]); return false; }
    this.rideQ.slerp(p.quat, 1 - Math.exp(-dt * 4)); C.position.set(0, 4.6, 19).applyQuaternion(this.rideQ).add(p.pos); C.quaternion.copy(this.rideQ); _e.set(G.shakeV.x - .06, G.shakeV.y, G.shakeV.z, 'YXZ'); C.quaternion.multiply(_q.setFromEuler(_e)); C.near = .4; C.fov = 62; return true;
  }
  enter(ship, at = null) {
    const { game: G, sim } = this, A = sim.actions.get(ship); let room = at; if (!room && A && !A.over) { let n = 0; for (const s of A.squads) if (s.side === A.side && s.n > n) { n = s.n; room = ship.comp.rooms[s.room]; } }
    G.walk = new Walk(ship, room); G.mode = 'walk'; const v = G.views.get(ship.hull); if (v && !v.allInterior) { v.allInterior = true; v.build(ship.body.slot); } G.ui.message(`Du bist an Bord von ${ship.name}`, 'info');
  }

  input(dt) {
    const { game: G, sim } = this; if (this.ride) { const n = G.player.input; n.yaw = n.pitch = n.roll = 0; n.boost = false; return true; } const W = G.mode === 'walk' ? G.walk : null, A = W && sim?.actions.get(W.ship); if (!A) { this.deck = null; return false; } if (!this.deck || this.deck.walk !== W || this.deck.action !== A) this.deck = new DeckFight(W, A, 0);
    const D = this.deck, hits = D.hits; D.step(dt, G.input.fire && !G.ui.damageOpen && !G.overlay && !A.over); if (D.hits !== hits) { G.hurt = Math.min(1, G.hurt + .5); G.shake = Math.min(1, G.shake + .3); G.audio.play('impact_small', { own: true, gain: .7 }); } if (D.health < .5) G.hurt = Math.max(G.hurt, .7 - D.health);
    if (W.done === 'hurt') { G.ui.message('Du wurdest verwundet und zur Brücke gebracht.', 'crit'); G.walk = null; G.mode = 'ship'; this.deck = null; } return false;
  }

  models() {
    const { props: P, scene } = this.game; if (P.sets['marine.leg']) return;
    // the lamps of a room exist only in the hull shader, so the figures bring their own: aState = (light of the room, emergency red, side)
    const mat = createPropMaterial(), old = mat.onBeforeCompile; mat.onBeforeCompile = (s) => { old(s); s.fragmentShader = s.fragmentShader.replace('totalEmissiveRadiance = sEmis;', 'if (slot == 5) sEmis = (vLit.z > .5 ? vec3(1., .13, .05) : vec3(.45, .78, 1.))*(.35 + 1.3*power); sEmis += sBase*lampCol*power*(.16 + .62*max(vLocN.y, 0.) + .3*(1. - abs(vLocN.y))*(.7 + .3*vLocN.z))*(1. - .4*sMetal); totalEmissiveRadiance = sEmis;'); }; mat.customProgramCacheKey = () => 'marine';
    for (const k of ['aim', 'ready', 'rest']) P.add(`marine.${k}`, buildMarine(k), 80, mat); P.add('marine.leg', buildMarine('leg'), 160, mat); P.add('marine.carbine', buildMarine('carbine'), 1, mat);
    const g = new THREE.BoxGeometry(1, 1, 1); g.translate(0, 0, -.5); this.bolts = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: 0xffffff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }), 96); this.bolts.frustumCulled = false; this.bolts.count = 0; this.bolts.setColorAt(0, HOT); this.bolts.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(this.bolts);
  }

  /** One glowing box from o along d. */
  glow(o, d, len, w, col) { const { bolts } = this, n = bolts.count; if (n >= 96 || len <= 0) return; _q.setFromUnitVectors(BACK, d); _m.compose(o, _q, _s.set(w, w, len)); bolts.setMatrixAt(n, _m2.multiplyMatrices(_ship, _m)); bolts.setColorAt(n, col); bolts.count = n + 1; }
  lamp(D, cell) { const r = D.ship.comp.rooms[D.cls.room[cell]]; this.lum = r ? r.light : 0; this.red = r ? r.red : 0; }
  leg(x, turn, side) { _m.makeRotationX(turn).setPosition(x, HIP, 0); this.game.props.put('marine.leg', _m2.multiplyMatrices(_root, _m), this.lum, this.red, side); }

  /** Figures, shots and the weapon in the hands, in the coordinates of the ship they are on. */
  figures() {
    const { game: G, deck: D, bolts } = this, P = G.props; bolts.count = 0;
    if (G.warming) { _ship.identity(); this.glow(_a.copy(G.camera.position), BACK, .01, .01, HOT); return; } if (!D || G.mode !== 'walk') return;
    const B = D.ship.body; _ship.compose(B.origin, B.quat, _s.set(1, 1, 1));
    for (const g of D.groups.values()) for (const f of g.figs) {
      this.lamp(D, f.cell); const run = Math.min(1, f.speed / 3), sw = Math.sin(f.stride) * .62 * run, still = f.given ? .04 : .2; _m.makeRotationY(f.yaw).setPosition(f.x, f.y + Math.abs(Math.cos(f.stride)) * .035 * run, f.z); _root.multiplyMatrices(_ship, _m); this.leg(-.1, sw + still * (1 - run), f.side); this.leg(.1, -sw - still * (1 - run), f.side);
      _m.makeRotationX((f.aim ? f.pitch * .8 : 0) - run * .1); _p.set(0, HIP, 0); _m2.makeTranslation(0, HIP, 0).multiply(_m); _m.makeTranslation(0, -HIP, 0); _m2.multiply(_m); P.put(f.given ? 'marine.rest' : f.aim ? 'marine.aim' : 'marine.ready', _m.multiplyMatrices(_root, _m2), this.lum, this.red, f.side);
    }
    for (const f of D.dead) { this.lamp(D, f.cell); const k = Math.min(1, f.t / .5); _e.set(k * k * Math.PI / 2, f.yaw + f.turn * k * .5, 0, 'YXZ'); _m.makeRotationFromEuler(_e).setPosition(f.x, f.y + .13 * k, f.z); _root.multiplyMatrices(_ship, _m); this.leg(-.1, .12 * k, f.side); this.leg(.1, -.06, f.side); P.put('marine.rest', _root, this.lum, this.red, f.side); }
    for (const s of D.shots) {
      _p.set(s.dx, s.dy, s.dz).normalize(); if (s.fresh) { s.fresh = false; this.bang(D, s); } const at = s.t * 260; if (s.t < .045) { _a.set(s.x, s.y, s.z); this.glow(_a, _p, s.mine ? .16 : .34, .032, HOT); for (let i = 0; i < 5; i++) { const w = s.x * 9 + s.z * 5 + i * 1.257; _f.set(Math.cos(w), Math.sin(w), 0).applyQuaternion(_q.setFromUnitVectors(BACK, _p)).addScaledVector(_p, .5).normalize(); this.glow(_a, _f, s.mine ? .07 : .15, s.mine ? .012 : .024, HOT); } }
      if (at < s.len) this.glow(_a.set(s.x, s.y, s.z).addScaledVector(_p, at), _p, Math.min(3.2, s.len - at), .014, s.side ? RED : WARM); else if (at < s.len + 14) this.glow(_a.set(s.x, s.y, s.z).addScaledVector(_p, s.len - .06), _p, .07, .09, HOT);
    }
    if (bolts.count) { bolts.instanceMatrix.needsUpdate = true; bolts.instanceColor.needsUpdate = true; }
    if (!D.action.over) { const W = G.walk, C = G.camera, v = Math.min(1, Math.hypot(W.vel.x, W.vel.z) / 4), low = D.reload > 0 ? Math.sin(Math.min(1, D.reload / 1.5) * Math.PI) : 0; _e.set(D.recoil * .035 - low * .7, low * .3, 0); _m.makeRotationFromEuler(_e).setPosition(Math.cos(W.bob) * .008 * v, Math.sin(W.bob * 2) * .007 * v - low * .06, D.recoil * .035); this.lamp(D, W.cell); P.put('marine.carbine', _m2.multiplyMatrices(C.matrixWorld, _m), this.lum, this.red, 0); }
  }
  bang(D, s) {
    const { game: G } = this, B = D.ship.body; _a.set(s.x, s.y, s.z); B.toWorld(_a, _b); const near = G.camera.position.distanceTo(_b) < 14; if (near) G.fx.light.flash(_b, D.ship.vel, G.world.time, .06, 3.6, 1, .74, .45, 2); const au = G.audio, name = au.defs?.board_shot ? 'board_shot' : 'pdc'; if (s.mine) { au.play(name, { own: true, gain: .55, pitch: 1.25 }); G.shake = Math.min(1, G.shake + .05); } else au.play(name, { pos: _b, gain: near ? .5 : .25, pitch: 1.1 + (s.x * 7 % 1) * .1 });
  }

  // --- pictures -------------------------------------------------------------------------------------------------
  present() {
    const { game: G, sim } = this; if (!sim) return;
    for (const p of sim.docked) if (p.state !== 'home' && p.body()) G.props.craftAt(p);
    this.figures(); if (G.warming) return;
    // the cutter glows and throws sparks
    for (const p of sim.docked) if (p.state === 'cut' && G.camera.position.distanceToSquared(p.pos) < 1e6 && Math.random() < .5) { _a.set(0, 0, 1).applyQuaternion(p.quat); _b.copy(p.pos).addScaledVector(_a, -7.6); G.fx.impact(_b, _a, p.vel, .35, 'pdc'); }
  }

  /** Data of a foreign ship in the form DeckPlan expects, five times a second. */
  viewOf(s) {
    let R = this.views.get(s); const T = this.game.world.time; if (!R) this.views.set(s, R = { plan: { n: s.cls.n, room: s.cls.room, type: s.cls.type }, alive: new Uint8Array(s.cls.count), rooms: s.comp.rooms.map((r) => ({ id: r.id, type: r.type, name: r.name })), planVersion: 0, seen: -1, at: -9 });
    if (T - R.at < .2 && T >= R.at) return R; R.at = T; for (const r of R.rooms) { const o = s.comp.rooms[r.id]; r.p = o.p; r.fire = o.fire; r.breach = o.breach; r.vent = o.vent; r.lost = o.lost; r.hp = o.hp; r.crew = o.crew; } const ver = s.hull.version + s.comp.version * 1e4; if (ver !== R.seen) { R.seen = ver; R.planVersion++; for (let i = 0; i < R.alive.length; i++) R.alive[i] = s.hull.owner[i] === s.body.slot ? 1 : 0; } return R;
  }

  hud(H, dt) {
    const { game: G, sim } = this, P = G.player, now = performance.now(); if (!sim || !H.ship.rooms) return; const own = sim.on(P); H.ship.board = this.board && G.walk && G.walk.ship !== P ? null : this.board;
    const W = G.mode === 'walk' ? G.walk : null, there = W && W.ship !== P ? W.ship : null; this.sight.set(this.deck && !this.deck.action.over ? this.deck : null);
    if (there) { const s = H.ship, R = this.viewOf(there); s.plan = R.plan; s.alive = R.alive; s.rooms = R.rooms; s.planVersion = R.planVersion; s.name = there.name; s.kind = there.cls.kind; this.layer.update(there, sim.on(there), 0, now); } else this.layer.update(own || P.bolts?.size ? P : null, own, 0, now); if (P.captured && P.side) H.note = `${P.name} wurde geentert. Du schaust zu.`; else H.note = null;
    if ((this.t -= dt) > 0) return; this.t = .15;
    if (!there && (own || P.bolts?.size || this.marked)) this.mark(H.ship.rooms, own, P); this.panel.set(G.mode === 'spectate' ? null : own ? this.defence(P, own) : this.attack(H), 0);
  }

  /** Squads and bolts for damage control. */
  mark(rooms, A, P) {
    for (const r of rooms) { r.foes = r.guards = 0; r.ordered = false; r.held = !!A?.hold[r.id]; r.bolt = !!P.bolts?.has(r.id); } this.marked = !!A || !!P.bolts?.size; if (!A) { this.board = this.marked ? { ship: P, me: 0 } : null; return; }
    const list = []; for (const s of A.squads) if (s.n > 0) { const r = rooms[s.room]; if (s.side === A.side) { r.foes += s.n; list.push({ n: s.n, room: s.room, text: this.does(P, s) }); } else { r.guards += s.n; if (s.order === s.room) r.ordered = true; } } this.board = { ship: P, action: A, me: 0, own: true, list, focus: this.lead(A)?.room ?? -1 };
  }

  does(ship, s) { const R = ship.comp.rooms; return s.fighting ? 'kämpfen' : s.cut > 0 ? (s.lock ? `gehen durch die Schleuse zu ${R[s.to].name}` : `schneiden das Schott zu ${R[s.to].name} auf`) : s.to >= 0 ? `rücken vor zu ${R[s.to].name}` : 'halten den Raum'; }

  defence(P, A) {
    const lead = this.lead(A), secs = Math.round(A.near), room = lead && P.comp.rooms[lead.room]; let say; if (A.capT > 0) say = `Brücke und Zentrale verloren. Noch ${Math.max(0, Math.ceil(BOARD.hold - A.capT))}${NB}s, dann gehört ihnen das Schiff.`; else if (!lead) say = 'Eine Enterfähre schneidet sich durch den Rumpf.'; else say = `${room.name}, Deck ${deckNo(P.cls, room.id)}: ${lead.fighting ? 'Gefecht' : `noch etwa ${Math.max(1, secs)}${NB}s bis zur Brücke`}.`;
    return { own: true, title: 'Eindringlinge an Bord', a: A.men(A.side), d: A.men(P.side), r: A.taken, progress: A.progress(), say };
  }
  lead(A) { let best = null, bw = 1e9; const key = A.keys()[0]; for (const s of A.squads) if (s.side === A.side && s.n > 0) { const w = (key ? A.field(key.id, A.side)[s.room] : 0) - (s.fighting ? 5 : 0); if (w < bw) { bw = w; best = s; } } return best; }

  attack(H) {
    const { game: G, sim } = this, P = G.player, t = G.mode === 'fighter' ? null : P.target; let A = null, ship = null; for (const [s, x] of sim.actions) if (!x.over && x.side === P.side && (x.by === P || s === t) && (!A || s === t)) { A = x; ship = s; }
    const pods = []; for (const x of G.world.craft) if (x.pod && !x.gone && x.from === P) pods.push(x);
    if (A && !A.men(A.side) && !pods.length && !sim.docked.some((p) => p.target === ship)) A = null;
    if (A) {
      const lead = this.lead(A), v = { title: 'Enterkommando', who: ship.name, a: A.men(A.side), d: A.men(ship.side), r: A.taken, progress: A.progress(), view: G.mode === 'walk' && G.walk.ship === ship ? null : this.viewOf(ship), go: G.mode === 'ship' && !this.ride && A.by === P && A.men(A.side) > 0 ? 'Selbst an Bord gehen' : '', ship, A, here: lead ? lead.room : -1 }; const r = lead && ship.comp.rooms[lead.room];
      v.say = A.capT > 0 ? `Brücke und Zentrale gehalten, noch ${Math.max(0, Math.ceil(BOARD.hold - A.capT))}${NB}s` : !lead ? 'Die Fähre schneidet sich durch den Rumpf.' : lead.fighting ? `Gefecht: ${r.name}` : lead.cut > 0 && !lead.lock ? `Schott zu ${ship.comp.rooms[lead.to].name} wird aufgeschnitten` : `Vormarsch: ${r.name}`; if (ship === t && G.mode === 'ship' && !(A.capT > 0) && !sim.check(P, ship)) v.more = true; return v;
    }
    if (pods.length) {
      const home = pods.filter((p) => p.state === 'home').length, x = pods.find((p) => p.state !== 'home') || pods[0], T = x.target; if (home === pods.length) return { title: 'Enterfähren', who: '', say: `Kehren um, noch ${metres(x.pos.distanceTo(P.pos))}` };
      const men = pods.reduce((n, p) => n + p.men, 0), wait = x.waited > 0; return { title: 'Enterfähren', who: T.name, go: this.ride ? 'Zurück ans Steuer' : G.mode === 'ship' ? 'In der Fähre mitfliegen' : '', say: wait ? `Schild ${SIDES[x.side4]} steht. Sie warten noch ${Math.max(0, Math.ceil(BOARD.wait - x.waited))}${NB}s.` : `${many(pods.length - home, 'Fähre', 'Fähren')} mit ${men} Marines, noch ${metres(Math.max(0, x.pos.distanceTo(T.pos) - T.shield.axes.x))}` };
    }
    if (!t || !t.cls || t.gone || G.mode !== 'ship' || sim.check(P, t)) return null; const p = sim.party(P), k = sim.odds(p.k * p.men, t); let guns = 0, all = 0; for (const g of t.turrets) if (g.type === 'pdc') { all++; if (g.alive) guns++; } return { title: 'Entern möglich', who: t.name, key: true, say: `${many(p.k, 'Fähre', 'Fähren')}, ${p.k * p.men} Marines gegen etwa ${Math.round(sim.guard(t))}. ${k > .61 ? 'Aussicht: gut.' : k > .39 ? 'Aussicht: offen.' : k > .2 ? 'Aussicht: schlecht.' : 'Besatzung zu stark, erst Räume zerstören.'}${t.ammo.pdc > 0 && guns > all * .5 ? ' Seine Nahabwehr steht noch.' : ''}` };
  }
}
const V = () => new THREE.Vector3(), M = () => new THREE.Matrix4(), _a = V(), _b = V(), _p = V(), _f = V(), _s = V(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _m = M(), _m2 = M(), _root = M(), _ship = M(), BACK = new THREE.Vector3(0, 0, -1);
const HOT = new THREE.Color(9, 6, 2.6), WARM = new THREE.Color(5, 3.6, 1.6), RED = new THREE.Color(6, 1.8, .8);
