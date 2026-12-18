// S01 · Titel „Lichtkegel“ – dunkler Museumssaal, die Taschenlampe tastet Exponate ab.
import * as THREE from 'three';
import './s01.css';
import { torch, fallbackTorch } from '../core/kit.js';
import { buildHall, BUSTS } from './s01-scene.js';
import { fallbackSVG } from './s01-fallback.js';

const easeInOut = (x) => x * x * (3 - 2 * x);
const easeOut = (x) => 1 - Math.pow(1 - x, 3);

// Kamera: Augenhöhe, leicht links versetzt, damit links unten Raum für den Titel bleibt
const SHOT = {
  wide: { pos: new THREE.Vector3(-0.7, 2.55, 8.6), look: new THREE.Vector3(1.0, 1.0, -3.6), fov: 38 },
  tall: { pos: new THREE.Vector3(1.9, 2.35, 5.4), look: new THREE.Vector3(2.1, 1.25, -4.6), fov: 52 },
};
const START_OFFSET = new THREE.Vector3(0.1, 0.12, 0.8); // Einfahrt: von weiter hinten

export default {
  id: 's01',
  title: 'Lichtkegel',
  kind: ['fall'],
  notes: {
    time: 'ca. 1½–2 Min. · anpassbar (Vorstellung kann kürzer oder länger sein)',
    goal:
      'Ankommen im Dunkeln. Die Jury erfährt in einem Bild, worum es geht: eine Lerneinheit zu <b>Design-Thinking-Kompetenz</b> (Profil 10, ◐ gemeinsam gestalten) und <b>Innovationskompetenz</b> (Profil 11, ↗ wagen &amp; verankern) – und dass sie heute nicht zuschaut, sondern als Lernende mitentscheidet. Der Museumsfall ist erfunden.',
    steps: [
      'Folie stehen lassen, bevor jemand spricht: Der Lichtkegel schwenkt von allein durch den Saal und bleibt kurz an den Exponaten hängen. 3–5 Sekunden Stille wirken.',
      'Person A übernimmt Maus oder Finger und leuchtet langsam über die Büsten, die Vitrine und das Bild. Zum Schluss einmal über den Titel leuchten – er fängt das Licht.',
      'Gruppe stellt sich kurz vor: je Person ein Satz, wer in dieser Lerneinheit welche Rolle hat (z. B. Moderation, Fallführung, Transfer). Reihenfolge und Länge frei.',
      'Auf die zwei Zeilen unten links zeigen: ◐ gemeinsam gestalten und ↗ wagen &amp; verankern. Die Merkworte sind unsere Kurzform (Modell); die Langform steht im Sprechimpuls.',
      'Auf die Plakette oben rechts hinweisen: „Übungsfall · fiktiv“.',
      'Ohne Maus (Beamer, Tablet): Die Lampe schwenkt allein weiter; mit dem Finger auf die Szene tippen lenkt sie ebenfalls.',
    ],
    say: [
      '„Guten Tag! Bevor wir anfangen: Schauen Sie kurz mit uns hin – was taucht im Licht auf, was bleibt im Dunkeln?“',
      '„Wir sind … [je Person ein Satz: Name und Rolle in dieser Lerneinheit].“',
      '„Heute sind Sie nicht unser Publikum, sondern unsere Lernenden. Sie werden gleich selbst entscheiden – und wir schauen gemeinsam, was daraus wird.“',
      '„Unser Thema sind zwei Future Skills. Design-Thinking-Kompetenz heißt: mit allen Beteiligten ergebnisoffen das Problem und die Lösung gestalten – gemeinsam, nicht im stillen Kämmerlein. Innovationskompetenz heißt: Experimentieren wagen, Fehler zulassen und Innovation in der Organisation fördern – also verankern.“',
      '„Future Skills heißt: handlungsfähig bleiben, wenn man nicht weiß, was kommt. Es geht also weniger um Wissen als um Haltung und Handeln.“',
      '„Dafür nehmen wir Sie mit in ein kleines Stadtmuseum bei Nacht. Das Museum gibt es nicht – der Fall ist erfunden. Die Fragen dahinter kennen Sie aus jedem Unternehmen.“',
      '„Und das hier ist unser Werkzeug: der Lichtkegel. Was wir anleuchten, sehen wir. Was wir nicht anleuchten, übersehen wir.“',
    ],
    resolve:
      '<b>Fakt:</b> Rahmen und Begriffe – Lerneinheit von Studierenden für Unternehmensvertretende als Lernende und Jury (Kursfolie S. 18), Future Skills als Handlungsfähigkeit in offenen Situationen (S. 39), die beiden Kompetenzprofile 10 (mit allen Beteiligten ergebnisoffen Problem und Lösung gestalten) und 11 (Experimentierbereitschaft, Fehlertoleranz, Innovation in der Organisation fördern) nach NextSkills. <b>Didaktisches Modell:</b> die Merkworte „gemeinsam gestalten“ und „wagen &amp; verankern“ als unsere Kurzform. <b>Erfundener Fall:</b> das Museum, die vier Büsten (Schülerin, Lehrer, Direktorin, Aufsicht) und alles, was dort passiert. Kleiner Vorgriff ohne Auflösung: Eine Büste steht abseits im Halbdunkel, links hinten – die Aufsicht. Nicht ansprechen; sie wird später zur Schlüsselfigur.',
    handover: '„Soweit der Saal. Aber warum ist das Museum überhaupt nervös? [Person B], erzähl, was hier tagsüber passiert.“',
    sources: ['kickoff-18', 'kickoff-39', 'nextskills-10', 'nextskills-11'],
  },

  build(ctx) {
    const el = ctx.el;
    el.innerHTML = `
      <div class="s01" data-s01>
        <div class="s01__stage gl-host" aria-hidden="true"></div>
        <div class="s01__veil" aria-hidden="true"></div>
        <p class="label s01__kicker">Lerneinheit <span aria-hidden="true">·</span> Future Skills</p>
        <header class="s01__plate">
          <h1 class="s01__title" aria-label="Lichtkegel"><span class="s01__word" data-text="Lichtkegel">Lichtkegel</span></h1>
          <p class="s01__sub">Ein Museum lernt <em>hinschauen</em></p>
          <ul class="s01__skills" aria-label="Die zwei Kompetenzen">
            <li><span class="k-dt">Design-Thinking-Kompetenz</span><span class="s01__verb">gemeinsam gestalten</span></li>
            <li><span class="k-inno">Innovationskompetenz</span><span class="s01__verb">wagen &amp; verankern</span></li>
          </ul>
        </header>
        <p class="hint s01__hint">Leuchten Sie hinein</p>
      </div>`;
    const root = el.querySelector('[data-s01]');
    const stage = root.querySelector('.s01__stage');
    const word = root.querySelector('.s01__word');
    root.classList.toggle('is-reduced', !!ctx.reducedMotion);

    // ---------- ohne WebGL: 2D-Saal + CSS-Taschenlampe ----------
    if (!ctx.gl) {
      root.classList.add('is-flat');
      stage.innerHTML = fallbackSVG();
      stage.classList.remove('gl-host');
      let off = null;
      const light = (x, y) => {
        const r = word.getBoundingClientRect();
        word.style.setProperty('--lx', `${x - r.left}px`);
        word.style.setProperty('--ly', `${y - r.top}px`);
        word.style.setProperty('--lr', `${Math.max(120, r.height * 1.4)}px`);
      };
      let raf = 0;
      const follow = () => {
        raf = requestAnimationFrame(follow);
        const cs = getComputedStyle(stage);
        const sr = stage.getBoundingClientRect();
        const fx = parseFloat(cs.getPropertyValue('--fx'));
        const fy = parseFloat(cs.getPropertyValue('--fy'));
        if (Number.isFinite(fx)) light(sr.left + fx, sr.top + fy);
      };
      return {
        enter() {
          off = fallbackTorch(stage, { radius: 260 });
          stage.style.setProperty('--fx', `${stage.clientWidth * 0.62}px`);
          stage.style.setProperty('--fy', `${stage.clientHeight * 0.45}px`);
          root.classList.add('is-on');
          follow();
        },
        leave() {
          cancelAnimationFrame(raf);
          off?.();
          off = null;
        },
        reset() {},
      };
    }

    // ---------- 3D ----------
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#05080f');
    scene.fog = new THREE.FogExp2('#05080f', 0.028);
    scene.environment = ctx.gl.envMap;
    scene.environmentIntensity = 0.05;
    const camera = new THREE.PerspectiveCamera(SHOT.wide.fov, 16 / 9, 0.1, 60);

    const H = buildHall(scene, { reflect: true, renderer: ctx.gl.renderer });

    // Taschenlampe: von links oben, knapp außerhalb des Bildes – der Kegel kreuzt die Szene
    const lamp = torch(ctx, {
      scene,
      camera,
      host: stage,
      targets: H.targets,
      origin: new THREE.Vector3(-3.6, 4.6, 5.4),
      intensity: 320,
      angle: 0.22,
      penumbra: 0.6,
      coneOpacity: 0.62,
      autoSweep: { center: new THREE.Vector3(1.2, 1.7, -5.6), radius: [2.4, 0.6] },
      plane: { normal: new THREE.Vector3(0, 1, 0), constant: 0 },
    });
    lamp.spot.shadow.mapSize.set(2048, 2048);
    lamp.spot.shadow.radius = 4;
    // feinere Kegel-Geometrie (weniger Facetten-Streifen) und hellerer, kaum gelber Schein
    {
      const g = new THREE.CylinderGeometry(0.012, 1, 1, 160, 1, true);
      g.translate(0, -0.5, 0);
      g.rotateX(-Math.PI / 2);
      lamp.cone.geometry.dispose();
      lamp.cone.geometry = g;
      lamp.cone.material.uniforms.uColor.value.set('#fff4d6');
    }
    const baseIntensity = lamp.spot.intensity;
    const baseCone = lamp.cone.material.uniforms.uOpacity.value;

    // Rundgang ohne Eingabe: verweilt an jedem Exponat
    const head = (b) => new THREE.Vector3(b.x, b.h + 0.85, b.z);
    const byKey = Object.fromEntries(BUSTS.map((b) => [b.key, b]));
    const stops = [
      head(byKey.schuelerin),
      head(byKey.lehrer),
      new THREE.Vector3(5.3, 1.3, 0.2), // Amphore
      new THREE.Vector3(8.2, 2.6, -5.6), // Gemälde
      head(byKey.direktorin),
      new THREE.Vector3(6.9, 1.9, 2.6), // Säule
      new THREE.Vector3(-2.6, 0.0, 1.8), // Boden vor dem Titel → Titel fängt Licht
      head(byKey.aufsicht).add(new THREE.Vector3(0.9, -0.2, 0.6)), // streift die Aufsicht nur
    ];
    const tour = new THREE.CatmullRomCurve3(stops, true, 'centripetal', 0.5);
    const SEG = 4.2; // s pro Exponat
    let tourT = 0;
    let userAt = -1e9;
    const pointerNdc = new THREE.Vector2();
    const camOff = new THREE.Vector2();
    const onPointer = (e) => {
      userAt = performance.now();
      const r = stage.getBoundingClientRect();
      pointerNdc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    };
    stage.addEventListener('pointermove', onPointer);
    stage.addEventListener('pointerdown', onPointer);

    let shot = SHOT.wide;
    let intro = 1; // 0 → 1
    let time = 0;
    const camPos = new THREE.Vector3();
    const camLook = new THREE.Vector3();
    const tmp = new THREE.Vector3();
    const tmp2 = new THREE.Vector3();
    let hostW = 1;
    let hostH = 1;

    const placeCamera = () => {
      const k = easeOut(intro);
      camPos.copy(shot.pos).addScaledVector(START_OFFSET, 1 - k);
      camLook.copy(shot.look);
      if (!ctx.reducedMotion) {
        camPos.x += Math.sin(time * 0.13) * 0.18 + camOff.x * 0.35;
        camPos.y += Math.sin(time * 0.21) * 0.05 + camOff.y * 0.15;
        camLook.x += camOff.x * 0.25;
      }
      camera.position.copy(camPos);
      camera.lookAt(camLook);
    };

    const flicker = (t) => {
      // Einschalten: zweimal kurz aufblitzen, dann voll
      if (t < 0.15) return 0;
      if (t < 0.24) return 0.7;
      if (t < 0.34) return 0.05;
      if (t < 0.42) return 0.9;
      if (t < 0.5) return 0.3;
      return Math.min(1, 0.85 + (t - 0.5) * 0.6);
    };
    let onT = 10;

    const frame = (rawDt, t) => {
      const dt = Math.max(0, Math.min(rawDt || 0, 0.1)); // Engine kann im ersten Frame negativ liefern
      time += ctx.reducedMotion ? 0 : dt;
      if (intro < 1) intro = Math.min(1, intro + dt / 5.5);
      camOff.lerp(pointerNdc, 1 - Math.exp(-1.6 * dt));
      placeCamera();

      // Rundgang
      const idle = performance.now() - userAt > 4000;
      if (idle && !ctx.reducedMotion) {
        tourT += dt / SEG;
        const n = stops.length;
        const i = Math.floor(tourT) % n;
        const f = tourT - Math.floor(tourT);
        const u = (i + easeInOut(Math.min(1, f / 0.55))) / n;
        lamp.aimAt(tour.getPoint(u % 1, tmp), 4200);
      }
      lamp.update(dt);

      // Einschalt-Flackern
      onT += dt;
      const fk = ctx.reducedMotion ? 1 : flicker(onT);
      lamp.spot.intensity = baseIntensity * fk;
      lamp.cone.material.uniforms.uOpacity.value = baseCone * fk;

      // Staub im Kegel
      const u = H.motes.material.uniforms;
      if (!ctx.reducedMotion) u.uTime.value = t;
      u.uSpotPos.value.copy(lamp.spot.position);
      u.uSpotDir.value.subVectors(lamp.aim, lamp.spot.position).normalize();
      u.uCos.value = Math.cos(lamp.spot.angle * 0.95);
      u.uOn.value = fk;

      // Titel fängt das Licht: Zielpunkt auf den Bildschirm projizieren
      tmp2.copy(lamp.aim).project(camera);
      const sr = stage.getBoundingClientRect();
      const wr = word.getBoundingClientRect();
      const sx = sr.left + (tmp2.x * 0.5 + 0.5) * sr.width;
      const sy = sr.top + (-tmp2.y * 0.5 + 0.5) * sr.height;
      const dist = camera.position.distanceTo(lamp.aim);
      const worldR = Math.tan(lamp.spot.angle) * lamp.spot.position.distanceTo(lamp.aim);
      const pxR = (worldR / (dist * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)))) * (sr.height / 2);
      word.style.setProperty('--lx', `${(sx - wr.left).toFixed(1)}px`);
      word.style.setProperty('--ly', `${(sy - wr.top).toFixed(1)}px`);
      word.style.setProperty('--lr', `${Math.max(60, pxR * 1.25 * fk).toFixed(1)}px`);
    };

    const resize = (w, h) => {
      hostW = w;
      hostH = h;
      shot = w / h < 1 ? SHOT.tall : SHOT.wide;
      camera.fov = shot.fov;
      camera.updateProjectionMatrix();
      if (H.reflector) {
        const pr = Math.min(ctx.gl.renderer.getPixelRatio(), 1.5);
        H.reflector.getRenderTarget().setSize(Math.round(w * pr * 0.5), Math.round(h * pr * 0.5));
      }
      H.motes.material.uniforms.uPx.value = (h / 900) * Math.min(ctx.gl.renderer.getPixelRatio(), 2);
      placeCamera();
    };

    ctx.gl.view({ host: stage, scene, camera, frame, resize });

    return {
      enter() {
        root.classList.add('is-on');
        if (!ctx.reducedMotion) {
          intro = 0;
          onT = 0;
          tourT = 0;
        } else {
          intro = 1;
          onT = 10;
          lamp.aimAt(new THREE.Vector3(1.2, 1.9, -5.7), 1e9);
        }
        userAt = -1e9;
      },
      leave() {
        root.classList.remove('is-on');
      },
      reset() {
        tourT = 0;
      },
    };
  },
};
