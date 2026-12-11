// Ein Tiefentest gegen die Szene hält den Regen hinter Wänden und Fensterrahmen.
// Die Länge einer Spur ergibt sich aus der Fallgeschwindigkeit und der Belichtungszeit.
import * as THREE from "three";
import { lerp, smooth } from "../core/math.js";

const COUNT = 9200;
const VERTEX = /* glsl */ `
  attribute vec4 aDrop;
  attribute float aRank;
  uniform float uTime, uRain, uNight;
  uniform vec2 uDrift, uWind;
  varying vec2 vShape;
  varying vec4 vColor;

  // Traufen aus blender/level/arch.py und yard.py, etwas größer als das jeweilige Dach.
  // Auch das beschädigte Werkstattdach hält den Innenraum frei.
  bool insideRoof(vec2 p, vec4 rect) {
    return all(greaterThanEqual(p, rect.xy)) && all(lessThanEqual(p, rect.zw));
  }
  float surface(vec2 p) {
    float y = -0.14;
    if (insideRoof(p, vec4(-7.94,-13.04,5.97,0.84))) y = 5.19 - 0.305 * abs(p.y + 6.1);
    if (insideRoof(p, vec4(5.42,-12.84,14.24,-2.36))) y = max(y, 4.49);
    if (insideRoof(p, vec4(-3.64,0.20,3.64,2.84))) y = max(y, 3.08 - 0.155 * p.y);
    if (insideRoof(p, vec4(-13.5,-19.14,-9.9,-15.66))) y = 2.43;
    return y;
  }
  void main() {
    float speed = mix(5.1, 8.6, aDrop.w);
    float cycle = aDrop.z + uTime * speed / 9.2;
    float driftFactor = 1.18 - 0.36 * aDrop.w;
    vec2 column = aDrop.xy * 34.0 + uDrift * driftFactor + floor(cycle) * vec2(13.13, -17.87);
    // Weltfeste Tropfen. Nur außerhalb des sichtbaren Radius auf der Gegenseite einsetzen.
    vec2 delta = mod(column - cameraPosition.xz + 17.0, 34.0) - 17.0;
    vec3 p = vec3(cameraPosition.x + delta.x, 9.0 - fract(cycle) * 9.2, cameraPosition.z + delta.y);
    float altitude = p.y - surface(p.xz);
    vec3 view = (modelViewMatrix * vec4(p, 1.0)).xyz;
    float distanceToEye = length(delta);
    float amount = smoothstep(0.0, 0.08, uRain - aRank)
                 * smoothstep(0.0, 0.13, altitude) * (1.0 - smoothstep(8.0, 9.0, p.y))
                 * smoothstep(0.65, 1.7, -view.z) * (1.0 - smoothstep(9.0, 16.8, distanceToEye));
    if (amount <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    vec2 wind = uWind * driftFactor;
    vec3 velocity = mat3(modelViewMatrix) * vec3(wind.x, -speed, wind.y);
    // Bildschirmnormale der projizierten Flugbahn, auch wenn die Kamera kippt.
    vec2 tangent = velocity.xy * view.z - view.xy * velocity.z;
    vec2 across = vec2(-tangent.y, tangent.x) / max(length(tangent), 0.001);
    float halfWidth = max(0.0035, -view.z * 0.00165);
    view -= velocity * position.y * mix(0.015, 0.022, aDrop.w);
    view.xy += across * position.x * halfWidth;
    gl_Position = projectionMatrix * vec4(view, 1.0);
    vShape = position.xy;
    vec3 color = mix(vec3(0.27, 0.30, 0.32), vec3(0.022, 0.027, 0.036), uNight);
    vec3 toPorch = p - vec3(0.92, 1.9, 0.50);
    color += uNight * vec3(0.55, 0.36, 0.19) / (1.0 + dot(toPorch, toPorch));
    float opacity = mix(0.095, 0.24, aDrop.w) * (1.0 - smoothstep(3.0, 17.0, distanceToEye) * 0.70);
    vColor = vec4(color, opacity * amount);
  }
`;

const FRAGMENT = /* glsl */ `
  varying vec2 vShape;
  varying vec4 vColor;
  void main() {
    float edge = 1.0 - smoothstep(0.06, 1.0, abs(vShape.x));
    float trail = smoothstep(0.0, 0.12, vShape.y) * (1.0 - smoothstep(0.25, 1.0, vShape.y));
    gl_FragColor = vec4(vColor.rgb, vColor.a * edge * trail);
  }
`;

export class Weather {
  constructor(scene, world, mode) {
    this.enabled = world.level?.rooms?.some((r) => r.name === "yard") ?? false;
    this.intensity = 0;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute("aDrop", new THREE.InstancedBufferAttribute(new Float32Array(COUNT * 4), 4));
    g.setAttribute("aRank", new THREE.InstancedBufferAttribute(Float32Array.from({ length: COUNT }, (_, i) => i / COUNT), 1));
    this.uniforms = {
      uTime: { value: 0 }, uRain: { value: 0 }, uNight: { value: mode === "night" ? 1 : 0 },
      uWind: { value: new THREE.Vector2() }, uDrift: { value: new THREE.Vector2() },
    };
    const material = new THREE.ShaderMaterial({
      uniforms: this.uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT,
      transparent: true, depthTest: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
    });
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.name = "yard_rain";
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2; // vor den transparenten Glasscheiben
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  reset(seed = 1) {
    // Eigener Zufallsstrom, damit beim Wiederholen dieselben Schauer wiederkehren.
    let s = (seed ^ 0x7d09e113) >>> 0;
    this.random = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
    const drops = this.mesh.geometry.attributes.aDrop;
    for (let i = 0; i < drops.array.length; i++) drops.array[i] = this.random();
    drops.needsUpdate = true;
    this.uniforms.uDrift.value.set(0, 0);
    this.phase = this.random() * Math.PI * 2;
    this.time = this.elapsed = 0;
    this.showers = 0;
    this.duration = 4 + this.random() * 3;
    this.start = 0.59;
    this.target = 0.74 + this.random() * 0.17;
    this.update(0);
  }

  update(dt, camera) {
    if (!this.enabled) return 0;
    this.time += dt;
    this.elapsed += dt;
    while (this.elapsed >= this.duration) {
      this.elapsed -= this.duration;
      const pause = this.start > 0.5 && this.target === 0;
      this.start = this.target;
      if (pause) {
        this.duration = 2.5 + this.random() * 4;
      } else {
        // Zwischen den Schauern Nieselregen, nach jedem zweiten Schauer eine trockene Pause.
        if (this.start > 0.5) this.target = ++this.showers % 2 === 0 ? 0 : 0.07 + this.random() * 0.17;
        else this.target = 0.55 + this.random() * 0.44;
        this.duration = 7 + this.random() * 10;
      }
    }
    const t = this.time, u = this.uniforms;
    this.intensity = lerp(this.start, this.target, smooth(this.elapsed / this.duration));
    const gust = Math.sin(t * 0.85 + this.phase) * 0.52 + Math.sin(t * 1.91) * 0.22;
    u.uWind.value.set(0.45 + this.intensity * (1.55 + gust), -0.42 + Math.sin(t * 0.59 + this.phase) * 0.54);
    u.uDrift.value.addScaledVector(u.uWind.value, dt);
    u.uRain.value = this.intensity;
    u.uTime.value = t;
    this.mesh.geometry.instanceCount = Math.ceil(COUNT * this.intensity);
    this.mesh.visible = this.intensity > 0.01;
    return this.intensity;
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
