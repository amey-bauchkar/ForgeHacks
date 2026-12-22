// Small helpers for the 3D scene: soft toy-like surfaces and simple shapes.
import * as T from "/static/vendor/three.bundle.min.js";

export const V = (x, y, z) => new T.Vector3(x, y, z);
export const C = (hex) => new T.Color(hex);
export const { lerp, clamp, smoothstep } = T.MathUtils;
export const ease = (t) => t * t * (3 - 2 * t);

export const shared = { uTime: { value: 0 }, uNight: { value: 0 }, uLantern: { value: V(0, 2, 0) }, uReveal: { value: 0 }, uHidden: { value: 1 }, uRim: { value: C("#ffb36b") } };
export const GLSL_NOISE = `
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vn(p); p=p*2.03+7.1; a*=.5; } return s; }`;
/** Toy-like surface: soft light, a warm rim, and hooks for small shader changes. */
export function toy(color, { rim = 0.35, vertex = "", pre = "", tint = "", glow = "", ...rest } = {}) {
  const m = new T.MeshLambertMaterial({ color, ...rest });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared);
    s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>\nvarying vec3 vW; uniform float uTime; ${pre.includes("//V") ? pre.split("//V")[1] : ""}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n${vertex}`)
      .replace("#include <project_vertex>", `#include <project_vertex>\nvec4 wp4 = vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwp4 = instanceMatrix*wp4;\n#endif\nvW=(modelMatrix*wp4).xyz;`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vW; uniform float uTime,uNight,uReveal,uHidden; uniform vec3 uLantern,uRim;${GLSL_NOISE}\n${pre.split("//V")[0]}`)
      .replace("#include <color_fragment>", `#include <color_fragment>\n${tint}`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>\n${glow}`)
      .replace("#include <opaque_fragment>", `float rimF = pow(1.-saturate(dot(normalize(normal),normalize(vViewPosition))),3.);\noutgoingLight += uRim*rimF*${rim.toFixed(2)}*(1.-.55*uNight)*(.35+.65*diffuseColor.rgb);\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => [vertex, pre, tint, glow, rim].join("|");
  return m;
}
export const glowMat = (color, power = 1) => { const m = new T.MeshBasicMaterial({ color: C(color).multiplyScalar(power) }); m.toneMapped = true; return m; };
export const mesh = (geo, mat, x = 0, y = 0, z = 0, o = {}) => {
  const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = o.cast ?? true; m.receiveShadow = o.receive ?? true;
  if (o.rot) m.rotation.set(...o.rot); if (o.scale) m.scale.set(...(Array.isArray(o.scale) ? o.scale : [o.scale, o.scale, o.scale])); return m;
};
export const group = (...kids) => { const g = new T.Group(); g.add(...kids.filter(Boolean)); return g; };
export const box = (w, h, d, r = 0.08) => new T.RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.1, h / 2.1, d / 2.1));
export const cyl = (a, b, h, n = 16) => new T.CylinderGeometry(a, b, h, n);
export const ball = (r, n = 24) => new T.SphereGeometry(r, n, Math.round(n * 0.7));

export const WOOD = () => toy("#8a4f35"), DARKWOOD = () => toy("#5b3040"), CREAM = () => toy("#ffeccd"), ROSE = () => toy("#d8405a"), NAVY = () => toy("#34305f"), GOLD = () => toy("#ffc23d", { rim: 0.6 });
