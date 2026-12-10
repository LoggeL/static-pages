// Anpassung der Lightmap-Materialien: kein doppeltes Umgebungslicht, Spiegelungen
// mit Lichtverdeckung und weiche Kontaktschatten (Kapsel-AO) unter Gegnern und Leichen.
import * as THREE from "three";

export const MAX_CAPSULES = 24;
export const capsuleUniforms = {
  uCapA: { value: Array.from({ length: MAX_CAPSULES }, () => new THREE.Vector4()) },
  uCapB: { value: Array.from({ length: MAX_CAPSULES }, () => new THREE.Vector4()) },
  uCapCount: { value: 0 },
};

const AO = /* glsl */ `
uniform vec4 uCapA[${MAX_CAPSULES}];
uniform vec4 uCapB[${MAX_CAPSULES}];
uniform int uCapCount;
varying vec3 vCapWorld;
float capsuleAO(vec3 p, vec3 n) {
  float occ = 1.0;
  for (int i = 0; i < ${MAX_CAPSULES}; i++) {
    if (i >= uCapCount) break;
    vec3 a = uCapA[i].xyz, b = uCapB[i].xyz;
    float r = uCapA[i].w;
    vec3 ba = b - a;
    float h = clamp(dot(p - a, ba) / max(dot(ba, ba), 1e-4), 0.0, 1.0);
    vec3 d = a + ba * h - p;
    float l = length(d);
    float f = clamp(1.0 - (l - r) / (r * 3.2), 0.0, 1.0);
    if (f <= 0.0) continue;
    float facing = clamp(dot(n, d / max(l, 1e-4)) * 0.6 + 0.4, 0.0, 1.0);
    occ *= 1.0 - 0.8 * f * f * facing;
  }
  return occ;
}
`;

export function patchStaticMaterial(material) {
  const lit = !!material.lightMap;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, capsuleUniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vCapWorld;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvCapWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    let maps = THREE.ShaderChunk.lights_fragment_maps;
    if (lit) maps = maps.replace("iblIrradiance += getIBLIrradiance( geometryNormal );", "");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\n" + AO)
      .replace("#include <lights_fragment_maps>", maps + `
        {
          float capOcc = capsuleAO(vCapWorld, inverseTransformDirection(geometryNormal, viewMatrix));
          #if defined( RE_IndirectDiffuse )
            irradiance *= capOcc;
          #endif
          #if defined( RE_IndirectSpecular )
            ${lit ? "radiance *= clamp(dot(irradiance, vec3(0.2126, 0.7152, 0.0722)) * 0.55, 0.03, 1.0);" : "radiance *= capOcc;"}
          #endif
        }
      `);
  };
  material.customProgramCacheKey = () => (lit ? "static-lit" : "static");
}
