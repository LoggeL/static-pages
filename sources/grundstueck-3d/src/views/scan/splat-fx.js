// Spark-Modifikator, der den Scan an das neue Haus anpasst (läuft je Splat auf der GPU):
// - Splats in den Räumen des Hauses ausblenden (nach Ausdehnung, nicht nur Mittelpunkt),
// - Schlagschatten des Hauses und Kontaktschatten auf den Scan legen,
// - Bewuchs, der das Haus von der Kamera aus verdeckt, durchscheinen lassen,
// - die weitere Umgebung leicht entsättigen, damit das Haus hervortritt.
import * as THREE from 'three';
import { dyno } from '@sparkjsdev/spark';
import { EXTENT_K, LONELY, buildVolumes, filledGrid } from './volumes.js';
import { DENSITY } from './scan-analysis.js';

const num = (v) => (Number.isInteger(v) ? `${v}.0` : String(+v.toFixed(5)));
const vec3 = (a) => `vec3(${a.map(num).join(', ')})`;

function glsl(spec, volumes) {
  const hl = spec.footprint.length / 2, hw = spec.footprint.width / 2;
  const eave = spec.heights.eaveBoundaryTopY;
  const tan = Math.tan(spec.roof.pitchRad);
  const n = volumes.length;
  return dyno.unindent(`
    const vec3 HOUSE_LO[${n}] = vec3[${n}](${volumes.map((v) => vec3(v.min)).join(', ')});
    const vec3 HOUSE_HI[${n}] = vec3[${n}](${volumes.map((v) => vec3(v.max)).join(', ')});
    const float HOUSE_MINH[${n}] = float[${n}](${volumes.map((v) => num(v.minH ?? -1000)).join(', ')});

    float houseGround(sampler2D tex, vec4 rect, vec2 xz) {
      ivec2 c = clamp(ivec2(floor((xz - rect.xy) * rect.z)), ivec2(0), textureSize(tex, 0) - 1);
      return texelFetch(tex, c, 0).r;
    }

    // Wert aus dem Dichteraster (scan-analysis.js), außerhalb 0
    float houseDensity(sampler2D tex, vec4 rect, vec3 w, float h) {
      ivec3 c = ivec3(floor(vec3((w.x - rect.x) * rect.z, (h - rect.w) * rect.z, (w.z - rect.y) * rect.z)));
      if (any(lessThan(c, ivec3(0))) || any(greaterThanEqual(c, ivec3(${DENSITY.nx}, ${DENSITY.ny}, ${DENSITY.nz})))) return 0.0;
      return texelFetch(tex, ivec2(c.x, c.y * ${DENSITY.nz} + c.z), 0).r * 255.0;
    }

    void houseClip(inout vec2 t, vec3 o, vec3 d, vec3 nrm, float k) {
      float dn = dot(nrm, d), dist = k - dot(nrm, o);
      if (abs(dn) < 1e-5) { if (dist < 0.0) t = vec2(1.0, -1.0); return; }
      float s = dist / dn;
      if (dn > 0.0) t.y = min(t.y, s); else t.x = max(t.x, s);
    }

    // Ein- und Austritt eines Strahls in den konvexen Hauskörper (Wände und Satteldach),
    // um m vergrößert. Kein Treffer: t.y < t.x.
    vec2 houseRay(vec3 o, vec3 d, float m) {
      vec2 t = vec2(0.0, 1.0e4);
      houseClip(t, o, d, vec3(1.0, 0.0, 0.0), ${num(hl)} + m);
      houseClip(t, o, d, vec3(-1.0, 0.0, 0.0), ${num(hl)} + m);
      houseClip(t, o, d, vec3(0.0, 0.0, 1.0), ${num(hw)} + m);
      houseClip(t, o, d, vec3(0.0, 0.0, -1.0), ${num(hw)} + m);
      houseClip(t, o, d, vec3(0.0, -1.0, 0.0), 1.8 + m);
      houseClip(t, o, d, vec3(0.0, 1.0, ${num(tan)}), ${num(eave + hw * tan)} + m);
      houseClip(t, o, d, vec3(0.0, 1.0, ${num(-tan)}), ${num(eave + hw * tan)} + m);
      return t;
    }

    // mode: x = Haus sichtbar, y = Bewuchs aus, z = Stärke der Durchsicht, w = Stärke der Tönung
    void houseFx(inout Gsplat g, mat4 inv, vec3 sun, vec3 cam, vec4 mode, vec4 rect, sampler2D ground, vec4 drect, sampler2D density) {
      if (!isGsplatActive(g.flags)) return;
      vec3 p = (inv * vec4(g.center, 1.0)).xyz;
      float h = g.center.y - houseGround(ground, rect, g.center.xz);
      float a = g.rgba.a;
      float r = length(max(abs(p.xz) - vec2(${num(hl)}, ${num(hw)}), 0.0));
      if (mode.y > 0.5) a *= 1.0 - smoothstep(0.35, 0.7, h);
      if (mode.x > 0.5) {
        mat3 basis = mat3(inv);
        vec3 ax = basis * quatVec(g.quaternion, vec3(g.scales.x, 0.0, 0.0));
        vec3 ay = basis * quatVec(g.quaternion, vec3(0.0, g.scales.y, 0.0));
        vec3 az = basis * quatVec(g.quaternion, vec3(0.0, 0.0, g.scales.z));
        vec3 ext = ${num(EXTENT_K)} * sqrt(ax * ax + ay * ay + az * az);
        for (int i = 0; i < ${n}; i++) {
          vec3 e = ext;
          if (HOUSE_MINH[i] > -999.0) {
            if (h <= HOUSE_MINH[i]) continue;
            e = min(ext, vec3(0.3));
          }
          if (all(greaterThan(p, HOUSE_LO[i] - e)) && all(lessThan(p, HOUSE_HI[i] + e))) { a = 0.0; break; }
        }
      }
      if (mode.x > 0.5 && mode.z > 0.0 && a > 0.0) {
        // Splats vor dem Haus (Sicht von der Kamera aus) ausdünnen, der Boden bleibt
        vec3 d = normalize(p - cam);
        vec2 t = houseRay(p, d, 0.35);
        float front = smoothstep(0.0, 0.9, t.y - t.x) * step(0.05, t.x);
        float lift = smoothstep(0.3, 0.9, h);
        a *= 1.0 - mode.z * front * lift;
      }
      vec3 c = g.rgba.rgb;
      // Aufräumen (wie cleanupAlpha in volumes.js): riesige und nadelförmige Splats am Rand,
      // Himmelsflecken und vereinzelte Schwebeteile verwischen den Blick aufs Haus
      if (mode.x > 0.5) {
        float big = max(g.scales.x, max(g.scales.y, g.scales.z));
        float mid = g.scales.x + g.scales.y + g.scales.z - big - min(g.scales.x, min(g.scales.y, g.scales.z));
        float away = smoothstep(1.0, 5.0, r);
        a *= 1.0 - away * smoothstep(0.22, 0.45, big);
        a *= 1.0 - away * smoothstep(0.1, 0.25, big) * (1.0 - smoothstep(0.08, 0.22, mid / big));
        // helle, blaustichige Flecken sind eingefangener Himmel
        float sky = smoothstep(0.6, 0.72, min(c.g, c.b)) * smoothstep(-0.02, 0.05, c.b - c.r);
        a *= 1.0 - sky * smoothstep(0.04, 0.1, big) * away;
        a *= 1.0 - smoothstep(2.6, 4.5, h) * smoothstep(4.0, 9.0, r);
        a *= 1.0 - smoothstep(0.8, 1.8, h) * smoothstep(9.0, 15.0, r);
        if (drect.z > 0.0 && a > 0.0) {
          float lonely = 1.0 - smoothstep(${num(LONELY[0])}, ${num(LONELY[1])}, houseDensity(density, drect, g.center, h));
          a *= 1.0 - lonely * max(smoothstep(0.25, 0.6, h) * smoothstep(0.8, 2.5, r), smoothstep(5.0, 8.0, r));
        }
        a *= 1.0 - (1.0 - smoothstep(0.12, 0.5, a)) * smoothstep(3.0, 9.0, r); // blasse Schleier
        a *= 1.0 - smoothstep(17.0, 27.0, r);
      }
      float tone = mode.w * smoothstep(2.5, 13.0, r);
      float lum = dot(c, vec3(0.299, 0.587, 0.114));
      g.rgba.rgb = mix(g.rgba.rgb, vec3(lum), 0.42 * tone);
      g.rgba.rgb = mix(g.rgba.rgb, vec3(0.83, 0.84, 0.80), 0.16 * tone);
      if (mode.x > 0.5) {
        vec2 t = houseRay(p, sun, 0.0);
        float soft = 0.12 + 0.035 * t.x;
        float shadow = smoothstep(-soft, soft, t.y - t.x);
        float ao = (1.0 - smoothstep(0.0, 1.2, r)) * (1.0 - smoothstep(0.1, 1.8, h));
        g.rgba.rgb *= mix(vec3(1.0), vec3(0.55, 0.59, 0.70), shadow * 0.9) * (1.0 - 0.3 * ao);
      }
      g.rgba.a = a;
      if (a <= 0.004) g.flags &= ~GSPLAT_FLAG_ACTIVE;
    }
  `);
}

export function createSplatFx({ spec, placement, ground, sunWorld }) {
  const volumes = buildVolumes(spec);
  const grid = filledGrid(ground);
  const tex = new THREE.DataTexture(grid.H, grid.cols, grid.rows, THREE.RedFormat, THREE.FloatType);
  tex.needsUpdate = true;

  // Platzhalter, bis die Auswertung der geladenen Stufe vorliegt (drect.z = 0: nicht benutzen)
  const densityTexture = (data, w, h) => {
    const t = new THREE.DataTexture(data, w, h, THREE.RedFormat, THREE.UnsignedByteType);
    t.unpackAlignment = 1;
    t.needsUpdate = true;
    return t;
  };
  let dtex = densityTexture(new Uint8Array(1), 1, 1);
  let density = null;

  const house = new THREE.Matrix4();
  const inv = new THREE.Matrix4();
  const u = {
    inv: new dyno.DynoMat4({ value: new THREE.Matrix4() }),
    sun: new dyno.DynoVec3({ value: new THREE.Vector3(0, 1, 0) }),
    cam: new dyno.DynoVec3({ value: new THREE.Vector3(0, 100, 0) }),
    mode: new dyno.DynoVec4({ value: new THREE.Vector4(1, 0, 0.88, 1) }),
    rect: new dyno.DynoVec4({ value: new THREE.Vector4(grid.x0, grid.z0, 1 / grid.cell, 0) }),
    ground: new dyno.DynoSampler2D({ value: tex }),
    drect: new dyno.DynoVec4({ value: new THREE.Vector4(0, 0, 0, 0) }),
    density: new dyno.DynoSampler2D({ value: dtex }),
  };
  const globals = glsl(spec, volumes);
  const modifier = dyno.dynoBlock({ gsplat: dyno.Gsplat }, { gsplat: dyno.Gsplat }, ({ gsplat }) => {
    const node = new dyno.Dyno({
      inTypes: { gsplat: dyno.Gsplat, inv: 'mat4', sun: 'vec3', cam: 'vec3', mode: 'vec4', rect: 'vec4', ground: 'sampler2D', drect: 'vec4', density: 'sampler2D' },
      outTypes: { gsplat: dyno.Gsplat },
      globals: () => [dyno.defineGsplat, globals],
      statements: ({ inputs, outputs }) => dyno.unindentLines(`
        ${outputs.gsplat} = ${inputs.gsplat};
        houseFx(${outputs.gsplat}, ${inputs.inv}, ${inputs.sun}, ${inputs.cam}, ${inputs.mode}, ${inputs.rect}, ${inputs.ground}, ${inputs.drect}, ${inputs.density});
      `),
    });
    return { gsplat: node.apply({ gsplat, ...u }).gsplat };
  });

  const camLocal = new THREE.Vector3();
  const fx = {
    volumes,
    grid,
    modifier,
    setPlacement(pl) {
      house.makeRotationY(pl.rotationY).setPosition(...pl.center);
      inv.copy(house).invert();
      u.inv.value.copy(inv);
      u.sun.value.copy(sunWorld).applyAxisAngle(new THREE.Vector3(0, 1, 0), -pl.rotationY).normalize();
    },
    // Ergebnis von analyzeScan der geladenen Stufe (null: ohne)
    setDensity(d) {
      density = d;
      dtex.dispose();
      dtex = d ? densityTexture(d.data, d.nx, d.ny * d.nz) : densityTexture(new Uint8Array(1), 1, 1);
      u.density.value = dtex;
      u.drect.value.set(d?.x0 ?? 0, d?.z0 ?? 0, d ? 1 / d.cell : 0, d?.hMin ?? 0);
    },
    setMode({ house: houseOn, vegetationOff, seeThrough, tone }) {
      u.mode.value.set(houseOn ? 1 : 0, vegetationOff ? 1 : 0, seeThrough, tone);
    },
    // true, wenn sich die Kamera merklich bewegt hat (dann muss Spark neu erzeugen)
    setCamera(position) {
      camLocal.copy(position).applyMatrix4(inv);
      if (camLocal.distanceToSquared(u.cam.value) < 4e-4) return false;
      u.cam.value.copy(camLocal);
      return true;
    },
    // Dieselben Räume für den Mess-Worker: Splat-lokal → Haus-lokal bzw. Welt
    maskSpec(mesh, { house: houseOn, vegetationOff }) {
      mesh.updateMatrixWorld(true);
      return {
        volumes: houseOn ? volumes : [],
        matrix: new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld).elements.slice(),
        world: mesh.matrixWorld.elements.slice(),
        grid,
        maxH: vegetationOff ? 0.5 : null,
        cleanup: houseOn ? { hl: spec.footprint.length / 2, hw: spec.footprint.width / 2, density } : null,
      };
    },
    dispose() { tex.dispose(); dtex.dispose(); },
  };
  fx.setPlacement(placement);
  return fx;
}
