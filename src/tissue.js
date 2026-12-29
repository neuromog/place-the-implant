import * as THREE from 'three'

// Wet living tissue. Vertex colors carry the base color, and their alpha carries how open each
// point is to the light, worked out ahead of time so the grooves between folds go dark and red.
export function makeTissue({ hand, handRadius, cut, folia = false, blush = true, ...options }) {
  const uniforms = { uCut: cut, uHand: { value: hand }, uRadius: { value: handRadius }, uShow: { value: 0 } }
  const material = new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    roughness: 0.55,
    clearcoat: 0.5,
    clearcoatRoughness: 0.24,
    ...options,
  })
  if (folia) material.defines.FOLIA = ''
  if (blush) material.defines.BLUSH = ''
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorld;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWorld;
        uniform vec3 uHand;
        uniform float uRadius;
        uniform float uShow;
        uniform float uCut;
        float hash3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float noise3(vec3 x) {
          vec3 i = floor(x), f = fract(x);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z);
        }
        #ifdef FOLIA
          // Thin leaf-like ridges fanning out from the middle of the cerebellum.
          float leaf(vec3 p) {
            vec3 q = p - vec3(0.0, -30.0, 2.0);
            float w = atan(q.y, length(vec2(q.z, 0.35 * q.x))) * 62.0 + 3.0 * noise3(p * 0.07) + 0.9 * noise3(p * 0.22);
            float fade = 1.0 - smoothstep(0.35, 1.1, fwidth(w));
            return mix(0.75, pow(abs(sin(w * 1.45)), 0.5), fade);
          }
          float bumps(vec3 p) { return 0.42 * leaf(p) + 0.05 * noise3(p * 2.5); }
        #else
          float bumps(vec3 p) { return 0.34 * noise3(p * 0.42) + 0.1 * noise3(p * 1.9) + 0.05 * noise3(p * 4.6); }
        #endif`,
      )
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vWorld.y > uCut) discard;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        #ifdef BLUSH
        {
          // Color shifts across the brain instead of one flat pink: warm and pale on top, coral at
          // the front, mauve toward the back and base, with redder grooves and soft patches.
          float patchy = noise3(vWorld * 0.035) * 0.6 + noise3(vWorld * 0.09) * 0.4;
          float high = smoothstep(-62.0, 74.0, vWorld.y + 34.0 * (patchy - 0.5));
          float back = smoothstep(-80.0, 88.0, vWorld.z + 40.0 * (patchy - 0.5));
          vec3 base = mix(vec3(0.68, 0.36, 0.49), vec3(1.18, 1.12, 1.04), high);
          vec3 along = mix(vec3(1.10, 0.92, 0.84), vec3(0.86, 0.84, 1.16), back);
          float crown = smoothstep(0.08, 0.40, vColor.a);
          vec3 fold = mix(vec3(0.78, 0.38, 0.40), vec3(1.10, 1.14, 1.14), crown);
          diffuseColor.rgb *= base * along * fold * mix(0.88, 1.12, patchy);
        }
        #endif`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        {
          float e = 0.12;
          float b0 = bumps(vWorld);
          vec3 g = vec3(bumps(vWorld + vec3(e,0,0)) - b0, bumps(vWorld + vec3(0,e,0)) - b0, bumps(vWorld + vec3(0,0,e)) - b0) / e;
          normal = normalize(normal - 0.55 * (viewMatrix * vec4(g, 0.0)).xyz);
        }`,
      )
      .replace(
        '#include <aomap_fragment>',
        `float open = clamp(vColor.a * 2.0, 0.0, 1.0);
        #ifdef FOLIA
          open *= mix(0.35, 1.0, leaf(vWorld));
        #endif
        vec3 bleed = pow(vec3(open), vec3(0.8, 1.35, 1.35));
        reflectedLight.indirectDiffuse *= bleed;
        reflectedLight.directDiffuse *= mix(vec3(0.42, 0.13, 0.12), vec3(1.0), smoothstep(0.0, 0.75, open));
        reflectedLight.indirectSpecular *= open * open;
        reflectedLight.directSpecular *= open;
        #ifdef USE_CLEARCOAT
          clearcoatSpecularIndirect *= open * open;
          clearcoatSpecularDirect *= open;
        #endif`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          float d = distance(vWorld, uHand);
          float fill = 1.0 - smoothstep(uRadius * 0.55, uRadius * 1.05, d);
          diffuseColor.rgb *= 1.0 - 0.6 * uShow * fill;
          float w = fwidth(d) * 1.2;
          float ring = (1.0 - smoothstep(0.22, 0.22 + w, abs(d - uRadius))) * smoothstep(0.12, 0.3, vColor.a);
          totalEmissiveRadiance += vec3(0.12, 0.55, 1.0) * uShow * (0.95 * fill + 2.2 * ring);
          totalEmissiveRadiance += vec3(0.3, 0.7, 1.0) * 1.6 * smoothstep(uCut - 1.6, uCut, vWorld.y);
        }`,
      )
  }
  material.userData.uniforms = uniforms
  return material
}
