// The mail valley: decoration only. Every shape is made here in code, no models or pictures are loaded.
// The page works without this file. It never receives email text, only words like "danger" or "clear".
import * as T from "/static/vendor/three.bundle.min.js";
import { FULL_COAT, makeBird, poseBird, setCoat } from "/static/canary.js";
import { STAGE_FLAT, STAGE_PATHS, makeStage, onStage } from "/static/replay.js";
import { V, C, lerp, clamp, smoothstep, ease, shared, GLSL_NOISE, toy, glowMat, mesh, group, box, cyl, ball, WOOD, DARKWOOD, ROSE, GOLD } from "/static/toybox.js";

let seed = 7;
const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (b - a) * (seed / 2147483647); };
const pick = (list) => list[Math.floor(rnd(0, list.length - 0.001))];

/* ------------------------------------------------------------------ the land */
const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
function noise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), u = ease(x - xi), v = ease(z - zi);
  return lerp(lerp(hash(xi, zi), hash(xi + 1, zi), u), lerp(hash(xi, zi + 1), hash(xi + 1, zi + 1), u), v);
}
const PADS = { home: [0, 0, 6.5], xray: [-23, -9, 6.5], faces: [24, -13, 7], drill: [25, 13, 6], lab: [-21, 17, 7] };
const streamX = (z) => 11.5 + 2.6 * Math.sin(z * 0.13) + 0.02 * z;
const PATHS = [["home", "xray"], ["home", "faces"], ["home", "drill"], ["home", "lab"], ["xray", "lab"]].map(([a, b], i) => {
  const A = PADS[a], B = PADS[b], mid = [(A[0] + B[0]) / 2 + (i % 2 ? 3 : -2), (A[1] + B[1]) / 2 + (i % 2 ? -3 : 4)];
  return Array.from({ length: 26 }, (_, k) => { const t = k / 25, s = 1 - t; return [s * s * A[0] + 2 * s * t * mid[0] + t * t * B[0], s * s * A[1] + 2 * s * t * mid[1] + t * t * B[1]]; });
});
PATHS.push(Array.from({ length: 30 }, (_, k) => [-4 + Math.sin(k * 0.32) * 5 - k * 0.5, -4 - k * 1.9]));   // up into the hills
const OLD_PATHS = PATHS.length;
PATHS.push(...STAGE_PATHS);
const pathDist = (x, z, count = PATHS.length) => { let d = 1e9; for (const p of PATHS.slice(0, count)) for (const q of p) { const a = x - q[0], b = z - q[1], n = a * a + b * b; if (n < d) d = n; } return Math.sqrt(d); };
const plazaDist = (x, z) => Math.min(...Object.values(PADS).map(([a, b, r]) => Math.hypot(x - a, z - b) - r * 0.72));
function height(x, z) {
  const r = Math.hypot(x, z);
  let h = (noise(x * 0.09, z * 0.09) - 0.4) * 1.5 + smoothstep(r, 36, 80) * (8 + 13 * noise(x * 0.045 + 9, z * 0.045));
  h += smoothstep(r, 40, 70) * noise(x * 0.16, z * 0.16) * 5;
  for (const [a, b, s] of [...Object.values(PADS), STAGE_FLAT]) h = lerp(h, 0, 1 - smoothstep(Math.hypot(x - a, z - b), s, s + 7));
  const d = Math.abs(x - streamX(z));
  h = lerp(h, 0, (1 - smoothstep(d, 3, 9)) * (1 - smoothstep(-z, 30, 46)));
  return h - 1.5 * (1 - smoothstep(d, 1.3, 3.1)) * (1 - smoothstep(-z, 34, 40));
}

/* ------------------------------------------------------------------ props */
function envelopeHouse(w, h, wall, roof, seal) {
  const g = new T.Group(), d = w * 0.8, lit = glowMat("#ffb84d", 1.5);
  g.add(mesh(box(w, h, d, 0.16), toy(wall), 0, h / 2, 0), mesh(box(w + 0.3, 0.3, d + 0.3, 0.1), toy("#8f7fb8"), 0, 0.1, 0));
  const prism = (hw, hh, depth) => { const s = new T.Shape(); s.moveTo(-hw, 0); s.lineTo(0, hh); s.lineTo(hw, 0); s.closePath(); return new T.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.09, bevelThickness: 0.09, bevelSegments: 3 }); };
  g.add(mesh(prism(w / 2 + 0.35, w * 0.56, d + 0.5), toy(roof), 0, h - 0.05, -d / 2 - 0.25));
  // the front looks like an open envelope: flap lines and a wax seal
  const line = toy("#c99a86");
  for (const s of [-1, 1]) g.add(mesh(box(w * 0.62, 0.07, 0.05, 0.02), line, s * w * 0.235, h * 0.74, d / 2 + 0.03, { rot: [0, 0, s * 0.62], cast: false }));
  g.add(mesh(cyl(0.3, 0.33, 0.12, 20), toy(seal, { rim: 0.6 }), 0, h * 0.62, d / 2 + 0.06, { rot: [1.57, 0, 0] }));
  g.add(mesh(box(0.72, 1.2, 0.12, 0.3), toy("#5b3040"), 0, 0.68, d / 2 + 0.03), mesh(ball(0.05, 8), GOLD(), 0.22, 0.7, d / 2 + 0.12));
  for (const s of [-1, 1]) g.add(mesh(box(0.62, 0.62, 0.1, 0.08), toy("#5b3040"), s * w * 0.31, h * 0.42, d / 2 + 0.02), mesh(box(0.46, 0.46, 0.1, 0.05), lit, s * w * 0.31, h * 0.42, d / 2 + 0.05, { cast: false }), mesh(box(0.05, 0.46, 0.05, 0.01), toy("#5b3040"), s * w * 0.31, h * 0.42, d / 2 + 0.1));
  g.add(mesh(box(0.55, 1.5, 0.55, 0.06), toy("#a26bb5"), w * 0.27, h + w * 0.42, -d * 0.2), mesh(box(0.72, 0.2, 0.72, 0.05), toy("#7d4f9b"), w * 0.27, h + w * 0.42 + 0.78, -d * 0.2));
  return g;
}
function lampPost(bulbs) {
  const bulb = glowMat("#ffcf70", 2.2), g = group(mesh(cyl(0.2, 0.28, 0.5, 8), toy("#6a5a9c")), mesh(cyl(0.07, 0.11, 2.7, 10), toy("#e9dcf0"), 0, 1.4, 0), mesh(cyl(0.3, 0.16, 0.14, 8), toy("#6a5a9c"), 0, 2.76, 0), mesh(ball(0.24, 16), bulb, 0, 3.02, 0, { cast: false }), mesh(new T.ConeGeometry(0.36, 0.3, 8), toy("#6a5a9c"), 0, 3.32, 0));
  bulbs.push(bulb); return g;
}
function envelopeGeo() {
  const tri = (pts, c) => { const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(new Float32Array(pts), 3)); g.setAttribute("normal", new T.BufferAttribute(new Float32Array(9).map((_, i) => (i % 3 === 2 ? 1 : 0)), 3)); g.userData.c = c; return g; };
  const flat = (g, c) => { const o = g.index ? g.toNonIndexed() : g; o.deleteAttribute("uv"); o.userData.c = c; return o; };
  const parts = [flat(new T.PlaneGeometry(0.8, 0.52), "#fff6e2"), tri([-0.4, 0.26, 0.012, 0, -0.05, 0.012, 0.4, 0.26, 0.012], "#e7b59a"), tri([-0.36, 0.26, 0.016, 0, 0, 0.016, 0.36, 0.26, 0.016], "#ffe6c4"), flat(new T.CircleGeometry(0.075, 14).translate(0, 0.0, 0.022), "#d8405a")];
  for (const g of parts) { const c = C(g.userData.c), n = g.attributes.position.count; g.setAttribute("color", new T.BufferAttribute(new Float32Array(n * 3).map((_, i) => [c.r, c.g, c.b][i % 3]), 3)); }
  return T.mergeGeometries(parts);
}
function scribbles(hidden) {
  const c = document.createElement("canvas"); c.width = 768; c.height = 960;
  const g = c.getContext("2d"); let s = 3; const r = () => ((s = (s * 48271) % 2147483647) / 2147483647);
  g.fillStyle = hidden ? "#000" : "#fff3dc"; g.fillRect(0, 0, 768, 960); g.lineCap = "round";
  const word = (x, y, w, color, k) => { g.strokeStyle = color; g.lineWidth = k; g.beginPath(); for (let i = 0; i <= w; i += 7) g.lineTo(x + i, y + Math.sin(i * 0.33 + x) * k * 0.62 * (0.5 + r())); g.stroke(); };
  const row = (y, color, k, to = 660) => { let x = 84; while (x < to - 40) { const w = 34 + r() * 88; word(x, y, Math.min(w, to - x), color, k); x += w + 28; } };
  if (!hidden) {
    g.fillStyle = "#e9cfa8"; for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? "#d8405a" : "#6a5acd"; g.fillRect(i * 48, 0, 34, 20); g.fillRect(i * 48, 940, 34, 20); }
    g.fillStyle = "#d8405a"; g.fillRect(600, 62, 100, 118); g.fillStyle = "#ffd98a"; g.fillRect(612, 74, 76, 94); g.fillStyle = "#ffb300"; g.beginPath(); g.arc(650, 124, 24, 0, 7); g.fill();
    word(84, 122, 290, "#3b2f63", 17); for (const y of [262, 316, 370, 640, 694, 846]) row(y, "#5b4f86", 9, y === 846 ? 360 : 680);
  } else for (const y of [444, 500, 556, 764]) row(y, "#ffffff", 12, y === 764 ? 560 : 690);
  const t = new T.CanvasTexture(c); t.colorSpace = hidden ? "" : T.SRGBColorSpace; t.anisotropy = 4; return t;
}

/* ------------------------------------------------------------------ the stage */
export function start(canvas, { calm = false, onShot = () => {}, onIntroEnd = () => {}, onReady = () => {} } = {}) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(38, 1, 0.1, 420);
  const DAY = { fog: C("#f0a08c"), sun: C("#ffb765"), sky: C("#8f7dff"), ground: C("#c4705c"), rim: C("#ffb36b") };
  const NIGHT = { fog: C("#1f2768"), sun: C("#7f9cff"), sky: C("#3a52c8"), ground: C("#23246a"), rim: C("#8fb0ff") };
  scene.fog = new T.FogExp2(DAY.fog.clone(), 0.0068);
  const hemi = new T.HemisphereLight(DAY.sky.clone(), DAY.ground.clone(), 1.75), sun = new T.DirectionalLight(DAY.sun.clone(), 4.6), face = new T.DirectionalLight("#ffd0b0", 0.7);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05; sun.shadow.radius = 5;
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 130 });
  face.position.set(4, 6, 20);
  scene.add(hemi, sun, sun.target, face);
  const lanternLight = new T.PointLight("#ffb648", 4, 16, 1.35), homeLight = new T.PointLight("#ff9f45", 14, 12, 1.8);
  homeLight.position.set(-5.4, 3, -2.2);
  scene.add(lanternLight, homeLight);

  // sky
  const sky = new T.Mesh(new T.SphereGeometry(300, 40, 24), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, fog: false, uniforms: shared,
    vertexShader: "varying vec3 vD; void main(){ vD=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: `varying vec3 vD; uniform float uTime,uNight; ${GLSL_NOISE}
    void main(){ vec3 d=normalize(vD); float y=d.y; vec3 sd=normalize(vec3(-.62,.2,-.76)); float s=max(dot(d,sd),0.);
      vec3 day=mix(vec3(1.,.56,.36),vec3(.93,.38,.5),smoothstep(0.,.16,y)); day=mix(day,vec3(.47,.28,.72),smoothstep(.1,.38,y)); day=mix(day,vec3(.15,.12,.42),smoothstep(.3,.85,y));
      day+=vec3(1.,.6,.25)*pow(s,7.)*.5+vec3(1.,.85,.55)*pow(s,240.)*2.2;
      vec3 night=mix(vec3(.24,.16,.5),vec3(.07,.05,.24),smoothstep(0.,.4,y)); night=mix(night,vec3(.02,.02,.1),smoothstep(.3,.9,y));
      vec3 c=mix(day,night,uNight);
      vec2 q=d.xz/(max(y,.02)+.28); float cl=smoothstep(.5,.78,fbm(q*1.5+uTime*.006)); c=mix(c,mix(vec3(1.,.6,.55),vec3(.26,.2,.5),uNight)+vec3(1.,.5,.2)*pow(s,4.)*.5*(1.-uNight),cl*.6*smoothstep(.02,.2,y));
      vec2 g=vec2(atan(d.z,d.x)*42.,asin(y)*42.); vec2 id=floor(g); float st=h21(id); vec2 o=fract(g)-.5-(vec2(h21(id+3.),h21(id+9.))-.5)*.6; float tw=.6+.4*sin(uTime*(1.+st*3.)+st*40.);
      c+=vec3(1.,.93,.8)*smoothstep(.075,.0,length(o))*step(.86,st)*tw*(1.-cl)*mix(smoothstep(.25,.7,y),1.,uNight)*1.5;
      gl_FragColor=vec4(c,1.); }` }));
  sky.frustumCulled = false; scene.add(sky);

  // ground with paths and stone plazas drawn in the shader
  const gg = new T.PlaneGeometry(190, 190, 210, 210).rotateX(-Math.PI / 2), gp = gg.attributes.position, near = new Float32Array(gp.count * 3);
  for (let i = 0; i < gp.count; i++) { const x = gp.getX(i), z = gp.getZ(i); gp.setY(i, height(x, z)); near.set([pathDist(x, z), plazaDist(x, z), Math.abs(x - streamX(z))], i * 3); }
  gg.setAttribute("aNear", new T.BufferAttribute(near, 3)); gg.computeVertexNormals();
  scene.add(mesh(gg, toy("#ffffff", {
    rim: 0,
    pre: `varying vec3 vN2;
      vec3 stones(vec2 p){ vec2 i=floor(p),f=fract(p); float a=9.,b=9.; vec2 id=vec2(0.); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),o=vec2(h21(i+g),h21(i+g+17.)); float d=length(g+o-f); if(d<a){b=a;a=d;id=i+g;}else if(d<b)b=d; } return vec3(b-a,h21(id),0.); }
      //Vattribute vec3 aNear; varying vec3 vN2;`,
    vertex: "vN2=aNear;",
    tint: `float n=fbm(vW.xz*.32), n2=vn(vW.xz*2.4); vec3 grass=mix(vec3(.30,.36,.07),vec3(.62,.46,.08),smoothstep(.3,.7,n)); grass=mix(grass,vec3(.66,.27,.20),smoothstep(4.,15.,vW.y)*.75*smoothstep(.35,.6,n)); grass*=.82+.3*n2;
      float pd=vN2.x+(n2-.5)*.7; vec3 dirt=mix(vec3(.80,.38,.20),vec3(.90,.50,.28),n2); vec3 col=mix(dirt,grass,smoothstep(.95,1.3,pd));
      vec3 st=stones(vW.xz*.62); vec3 slab=mix(vec3(.92,.66,.48),vec3(.98,.80,.62),st.y); slab=mix(vec3(.52,.27,.28),slab,smoothstep(.04,.11,st.x)); col=mix(slab,col,smoothstep(-.1,.12,vN2.y+(n2-.5)*.5));
      col=mix(vec3(.55,.36,.42),col,smoothstep(1.7,2.5,vN2.z+(n2-.5)*.5+step(38.,-vW.z)*9.)); diffuseColor.rgb*=col;`,
  }), 0, 0, 0, { cast: false }));

  // stream
  const wg = new T.PlaneGeometry(6, 118, 6, 90).rotateX(-Math.PI / 2), wp = wg.attributes.position;
  for (let i = 0; i < wp.count; i++) { const z = wp.getZ(i) + 21; wp.setZ(i, z); wp.setX(i, wp.getX(i) + streamX(z)); }
  scene.add(mesh(wg, toy("#ffffff", { rim: 0.1, tint: `float fx=vW.x-(11.5+2.6*sin(vW.z*.13)+.02*vW.z); float fl=fbm(vec2(fx*1.5,vW.z*.55-uTime*.7)); float foam=smoothstep(.56,.62,fl+.12*smoothstep(1.2,2.2,abs(fx))); diffuseColor.rgb=mix(mix(vec3(.10,.42,.55),vec3(.16,.62,.66),fl),vec3(1.,.9,.86),foam*.8);`, glow: "totalEmissiveRadiance+=vec3(1.,.5,.25)*pow(vn(vec2(vW.x*3.,vW.z*3.-uTime*1.4)),9.)*1.6*(1.-uNight);" }), 0, -0.72, 0, { cast: false }));
  // little bridge on the way to the mirrors and the bell
  for (const z of [-4.6, 4.8]) { const b = new T.Group(); for (let i = -5; i <= 5; i++) b.add(mesh(box(0.62, 0.16, 2.5, 0.05), WOOD(), i * 0.64, 0.55 - i * i * 0.022, 0, { rot: [0, 0, -i * 0.05] })); for (const s of [-1, 1]) for (let i = -2; i <= 2; i++) b.add(mesh(cyl(0.07, 0.08, 0.95, 8), DARKWOOD(), i * 1.45, 0.95 - i * i * 0.1, s * 1.15), i < 2 ? mesh(cyl(0.05, 0.05, 1.5, 8), DARKWOOD(), i * 1.45 + 0.72, 1.32 - (i * i + (i + 1) ** 2) * 0.05, s * 1.15, { rot: [0, 0, 1.57 - (i + 0.5) * 0.14] }) : new T.Group()); b.position.set(streamX(z), 0, z); scene.add(b); }

  // far ridges
  for (const [r, h, c] of [[118, 34, "#a5689f"], [150, 52, "#c98099"], [190, 66, "#e39c98"]]) {
    const n = 140, pos = [], idx = [];
    for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r, y = h * (0.35 + 0.75 * noise(Math.cos(a) * 3 + r, Math.sin(a) * 3) + 0.22 * noise(i * 0.55, r)); pos.push(x, -12, z, x, y, z); if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(new Float32Array(pos), 3)); g.setIndex(idx);
    const m = new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { ...shared, uC: { value: C(c) } }, vertexShader: "varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }", fragmentShader: `varying vec3 vP; uniform vec3 uC; uniform float uNight; void main(){ vec3 c=mix(uC*1.05+vec3(.35,.12,.05)*(1.-smoothstep(-5.,26.,vP.y)),uC*.22+vec3(.03,.02,.14),uNight); gl_FragColor=vec4(c,1.); }` });
    const o = new T.Mesh(g, m); o.frustumCulled = false; scene.add(o);
  }

  // trees, instanced
  const blob = (r, x, y, z, k = 1) => { const g = new T.IcosahedronGeometry(r, r > 0.75 ? 3 : 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const n = 1 + 0.16 * (noise(p.getX(i) * 2.6 + x * 9 + 30, p.getY(i) * 2.6 + p.getZ(i) * 2.1 + 30) - 0.5) * 2; p.setXYZ(i, p.getX(i) * n, p.getY(i) * n * k, p.getZ(i) * n); } g.translate(x, y, z); return g; };
  const strip = (g) => { const o = g.index ? g.toNonIndexed() : g; o.deleteAttribute("uv"); return o; };
  const crowns = [
    T.mergeGeometries([blob(1.15, 0, 2.7, 0), blob(0.85, 0.85, 2.25, 0.25), blob(0.8, -0.8, 2.35, -0.2), blob(0.72, 0.1, 3.5, 0.1), blob(0.6, 0.2, 2.1, 0.85)].map(strip)),
    T.mergeGeometries([blob(1.0, 0, 1.6, 0, 1.1), blob(0.8, 0, 2.6, 0, 1.15), blob(0.5, 0, 3.6, 0, 1.3)].map(strip)),
  ];
  const spots = [[], []];
  for (let tries = 0; tries < 5200 && spots[0].length + spots[1].length < 330; tries++) {
    const a = rnd(0, 6.283), r = 9 + 66 * Math.sqrt(rnd()), x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (pathDist(x, z, OLD_PATHS) < 2.6 || plazaDist(x, z) < 3.4 || Math.abs(x - streamX(z)) < 3.6 || (r < 30 && rnd() < 0.55)) continue;
    if (Object.values(PADS).some(([px, pz, s]) => Math.abs(x - px) < s + 1 && z > pz && z < pz + 17)) continue;       // keep the camera views open
    if (Math.abs(x + 2) < 9 && z > 2 && z < 22) continue;
    spots[r > 38 && rnd() < 0.62 ? 1 : 0].push([x, z, rnd(0.8, 1.5)]);
  }
  const leafCol = [["#ff8a1f", "#ffb01f", "#f2587a", "#e8443a", "#ffc93d", "#ff9ec0", "#b4b02a"], ["#5f8a3a", "#3f7d5c", "#93a02e", "#4a6f7e", "#c98f1c"]];
  const sway = "float sw=sin(uTime*1.1+instanceMatrix[3].x*.4+position.y)*.035*max(position.y-1.,0.); transformed.x+=sw; transformed.z+=sw*.6;";
  const dummy = new T.Object3D();
  crowns.forEach((g, k) => {
    const list = spots[k], im = new T.InstancedMesh(g, toy("#ffffff", { rim: 0.5, vertex: sway, tint: "float lf=vn(vW.xy*5.+vW.z*3.)*.6+vn(vW.zy*11.)*.4; diffuseColor.rgb*=.62+.72*smoothstep(.22,.75,lf);" }), list.length), tr = new T.InstancedMesh(cyl(0.14, 0.24, 2.2, 8), DARKWOOD(), list.length);
    list.forEach(([x, z, size], i) => { const s = onStage(x, z) ? 0 : size; dummy.position.set(x, height(x, z) - 0.1, z); dummy.rotation.set(0, rnd(0, 6), 0); dummy.scale.set(s, s * rnd(0.9, 1.2), s); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix); im.setColorAt(i, C(pick(leafCol[k]))); dummy.position.y += 0.95 * s; dummy.updateMatrix(); tr.setMatrixAt(i, dummy.matrix); });
    im.castShadow = tr.castShadow = im.receiveShadow = true; scene.add(im, tr);
  });

  // thick grass
  const blades = []; for (let i = 0; i < 6; i++) { const a = i * 1.05 + rnd(0, 0.6), g = new T.BufferGeometry(), w = 0.05, h = rnd(0.26, 0.46), lx = Math.cos(a) * 0.17, lz = Math.sin(a) * 0.17, bx = Math.cos(a) * 0.1, bz = Math.sin(a) * 0.1, sx = -Math.sin(a) * w, sz = Math.cos(a) * w;
    g.setAttribute("position", new T.BufferAttribute(new Float32Array([bx - sx, 0, bz - sz, bx + sx, 0, bz + sz, bx + lx * 0.4 - sx * 0.7, h * 0.55, bz + lz * 0.4 - sz * 0.7, bx + lx * 0.4 + sx * 0.7, h * 0.55, bz + lz * 0.4 + sz * 0.7, bx + lx, h, bz + lz]), 3)); g.setAttribute("normal", new T.BufferAttribute(new Float32Array(15).map((_, k) => (k % 3 === 1 ? 1 : 0)), 3)); g.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4]); blades.push(g); }
  const GRASS = calm || innerWidth < 700 ? 12000 : 30000;
  const grass = new T.InstancedMesh(T.mergeGeometries(blades), toy("#ffffff", { rim: 0, side: T.DoubleSide, pre: "varying float vH; //Vvarying float vH;", vertex: "vH=position.y*1.7; vec2 iw=instanceMatrix[3].xz; float wv=sin(uTime*1.7+iw.x*.35+iw.y*.2)+.5*sin(uTime*3.1+iw.x*.9); transformed.x+=wv*.09*position.y*1.6; transformed.z+=wv*.05*position.y;", tint: "diffuseColor.rgb*=mix(.62,1.5,clamp(vH*1.25,0.,1.));", glow: "totalEmissiveRadiance+=diffuseColor.rgb*mix(.3,.05,uNight);" }), GRASS);
  let placed = 0;
  for (let tries = 0; tries < GRASS * 4 && placed < GRASS; tries++) {
    const p = pick(Object.values(PADS)), a = rnd(0, 6.283), r = 3 + 15 * Math.sqrt(rnd()), x = p[0] + Math.cos(a) * r, z = p[1] + Math.sin(a) * r + 1.5;
    if (plazaDist(x, z) < 0.2 || Math.abs(x - streamX(z)) < 2.5 || pathDist(x, z) < 1.25) continue;
    dummy.position.set(x, height(x, z) - 0.03, z); dummy.rotation.set(0, rnd(0, 6), 0); const s = rnd(0.75, 1.35); dummy.scale.set(s, s * rnd(0.8, 1.25), s); dummy.updateMatrix(); grass.setMatrixAt(placed, dummy.matrix);
    grass.setColorAt(placed++, C("#7fa21e").lerp(C("#e9b321"), clamp(noise(x * 0.2, z * 0.2) * 1.3 - 0.25 + rnd(-0.1, 0.1), 0, 1)));
  }
  grass.count = placed; grass.receiveShadow = true; scene.add(grass);

  // flowers and stones
  const petal = T.mergeGeometries([...Array.from({ length: 5 }, (_, i) => new T.SphereGeometry(0.1, 8, 6).scale(1, 0.45, 0.75).translate(0.11, 0, 0).rotateY(i * 1.257).translate(0, 0.42, 0)), new T.CylinderGeometry(0.015, 0.02, 0.42, 5).translate(0, 0.21, 0)].map(strip));
  const flowers = new T.InstancedMesh(petal, toy("#ffffff"), 420), rocks = new T.InstancedMesh(strip(blob(0.5, 0, 0, 0, 0.72)), toy("#c4b2b0", { rim: 0.35 }), 90); let f = 0, k = 0;
  while (f < 420) { const p = pick(Object.values(PADS)), x = p[0] + rnd(-13, 13), z = p[1] + rnd(-12, 15); if (plazaDist(x, z) < 0.4 || Math.abs(x - streamX(z)) < 2.6 || pathDist(x, z) < 1.4) continue; dummy.position.set(x, height(x, z), z); dummy.rotation.set(rnd(-0.2, 0.2), rnd(0, 6), rnd(-0.2, 0.2)); dummy.scale.setScalar(rnd(0.8, 1.7)); dummy.updateMatrix(); flowers.setMatrixAt(f, dummy.matrix); flowers.setColorAt(f++, C(pick(["#ff5a4d", "#ff8fb1", "#fff0d0", "#b58cff", "#ff9a3d"]))); }
  while (k < 90) { const bank = k < 60, z = rnd(-34, 34), x = bank ? streamX(z) + pick([-1, 1]) * rnd(2, 3.1) : rnd(-40, 40); if (pathDist(x, z) < 1.6 || plazaDist(x, z) < 0.8) continue; dummy.position.set(x, height(x, z) + 0.08, z); dummy.rotation.set(rnd(0, 1), rnd(0, 6), 0); dummy.scale.setScalar(rnd(0.5, 1.5)); dummy.updateMatrix(); rocks.setMatrixAt(k++, dummy.matrix); }
  flowers.castShadow = rocks.castShadow = rocks.receiveShadow = true; scene.add(flowers, rocks);

  // homes, lamps, bunting
  const bulbs = [], at = (o, x, z, ry = 0, s = 1) => { o.position.set(x, height(x, z), z); o.rotation.y = ry; o.scale.setScalar(s); scene.add(o); return o; };
  at(envelopeHouse(4.6, 3, "#ffe9c9", "#cf3b4f", "#ffb300"), -7.6, -6.6, 0.55); at(envelopeHouse(3.6, 2.6, "#f6dcea", "#7a4bb0", "#d8405a"), 5.2, -9.5, -0.3); at(envelopeHouse(3.2, 2.4, "#ffe2b8", "#e27a2c", "#7a4bb0"), -14.2, -14.5, 0.4); at(envelopeHouse(3.4, 2.5, "#ffe9c9", "#3f8f8a", "#d8405a"), 17.5, -20, -0.2); at(envelopeHouse(3.4, 2.4, "#f6dcea", "#cf3b4f", "#ffb300"), -30, -17, 0.7); at(envelopeHouse(3.2, 2.5, "#ffe9c9", "#7a4bb0", "#ffb300"), 31, 5.5, -0.7); at(envelopeHouse(3.6, 2.6, "#ffe2b8", "#cf3b4f", "#7a4bb0"), -29, 11, 0.8);
  for (const [x, z] of [[-5.4, -1.2], [4.6, 0.4], [3.4, -5.6], [-15.6, -9.5], [-29.6, -9.5], [15.6, -10], [32.6, -11], [20.6, 15.2], [-17.6, 12.4], [-27.4, 18], [-11.5, -5]]) at(lampPost(bulbs), x, z);
  const envGeo = envelopeGeo(), envMat = toy("#ffffff", { side: T.DoubleSide, rim: 0.3, vertexColors: true });
  for (const [a, b] of [[[-5.4, -1.2], [3.4, -5.6]], [[-5.4, -1.2], [-11.5, -5]]]) { const p = V(a[0], height(...a) + 3, a[1]), q = V(b[0], height(...b) + 3, b[1]), m = p.clone().lerp(q, 0.5); m.y -= 1.3; const cv = new T.CatmullRomCurve3([p, m, q]); scene.add(mesh(new T.TubeGeometry(cv, 24, 0.018, 5), DARKWOOD(), 0, 0, 0, { receive: false })); for (let i = 1; i < 9; i++) { const o = cv.getPoint(i / 9), l = mesh(envGeo, i % 3 ? envMat : toy(pick(["#ffb3a6", "#c9b3ff", "#ffd98a"]), { side: T.DoubleSide, vertexColors: true }), o.x, o.y - 0.26, o.z, { scale: 0.72 }); l.rotation.y = Math.atan2(q.x - p.x, q.z - p.z) - 1.57; l.userData.swing = i; scene.add(l); swinging.push(l); } }

  // home: the mailbox
  const mailbox = group(mesh(cyl(0.16, 0.2, 1.7, 12), WOOD(), 0, 0.8, 0), mesh(box(1.5, 0.95, 1.9, 0.3), toy("#4c4aa8", { rim: 0.5 }), 0, 1.95, 0), mesh(cyl(0.75, 0.75, 1.9, 28), toy("#5a57c2", { rim: 0.5 }), 0, 2.15, 0, { rot: [1.57, 0, 0] }), mesh(box(0.9, 0.09, 0.06, 0.03), toy("#2b2863"), 0, 2.2, 0.97), mesh(box(0.08, 0.7, 0.08, 0.02), GOLD(), 0.82, 2.35, 0.3), mesh(box(0.08, 0.28, 0.45, 0.03), ROSE(), 0.83, 2.62, 0.48), mesh(envGeo, envMat, 0.05, 2.34, 1.05, { rot: [-0.25, 0, 0.12], scale: 0.95 }));
  mailbox.position.set(0, 0, 0); mailbox.rotation.y = -0.16; scene.add(mailbox);

  // the giant letter
  const letter = new T.Group(), pg = new T.PlaneGeometry(6.2, 7.75, 20, 26), pp = pg.attributes.position;
  for (let i = 0; i < pp.count; i++) { const x = pp.getX(i), y = pp.getY(i); pp.setZ(i, 0.05 * Math.sin(y * 1.2) + 0.32 * smoothstep(-y, 2.4, 3.9) ** 2 * (x > 0 ? 1.5 : 0.7) + 0.02 * x * x); }
  pg.computeVertexNormals();
  const paper = toy("#ffffff", { rim: 0.05, map: scribbles(false), emissive: "#ffffff", emissiveMap: scribbles(true), side: T.DoubleSide,
    glow: "float ld=distance(vW,uLantern); float lit=max(smoothstep(3.1,.9,ld),uReveal); float ink=emissiveColor.r; totalEmissiveRadiance=vec3(1.,.62,.03)*ink*lit*uHidden*1.7+vec3(1.,.62,.25)*smoothstep(3.4,.3,ld)*.16; diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.55,.45,.35),ink*lit*uHidden);" });
  letter.add(mesh(pg, paper, 0, 4.7, 0)); for (const s of [-1, 1]) letter.add(mesh(cyl(0.16, 0.22, 9.4, 12), WOOD(), s * 3.55, 4.5, -0.25), mesh(ball(0.3, 16), GOLD(), s * 3.55, 9.3, -0.25)); letter.add(mesh(cyl(0.11, 0.11, 7.5, 10), WOOD(), 0, 8.75, -0.22, { rot: [0, 0, 1.57] }));
  for (const x of [-2.4, 0, 2.4]) letter.add(mesh(box(0.22, 0.6, 0.26, 0.05), ROSE(), x, 8.6, -0.05));
  for (const [x, z] of [[PADS.xray[0] + 5.5, PADS.xray[1] + 0.6], [PADS.drill[0] - 2.9, PADS.drill[1] + 1.4]]) scene.add(mesh(cyl(0.95, 1.15, 2.2, 14), WOOD(), x, 1.05, z), mesh(cyl(0.88, 0.88, 0.06, 24), toy("#f0b27a"), x, 2.16, z));
  letter.position.set(PADS.xray[0], 0, PADS.xray[1] - 2.2); scene.add(letter);

  // five mirrors: one letter, many faces
  const mirrors = [];
  for (let i = 0; i < 5; i++) {
    const a = (i - 2) * 0.36, w = i === 3 ? 0.62 : 1, m = new T.Group(), s = new T.Shape(); s.moveTo(-w, 0); s.lineTo(-w, 2.6); s.absarc(0, 2.6, w, Math.PI, 0, true); s.lineTo(w, 0); s.closePath();
    const big = new T.Shape(); big.moveTo(-w - 0.22, -0.15); big.lineTo(-w - 0.22, 2.6); big.absarc(0, 2.6, w + 0.22, Math.PI, 0, true); big.lineTo(w + 0.22, -0.15); big.closePath();
    const tone = ["#ffe6c2", "#ffd0d8", "#2c2560", "#d9f0ff", "#ffe08a"][i], glass = toy(tone, { rim: 0.7, emissive: tone, emissiveIntensity: i === 2 ? 0.25 : 0.22 });
    m.add(mesh(new T.ExtrudeGeometry(big, { depth: 0.24, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 3 }), i % 2 ? toy("#7a4bb0", { rim: 0.5 }) : GOLD(), 0, 0.5, -0.27), mesh(new T.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: false }), glass, 0, 0.5, 0.05), mesh(box(w * 2 + 0.7, 0.35, 0.9, 0.1), toy("#8f7fb8"), 0, 0.17, 0));
    for (let l = 0; l < 6; l++) { const hid = (i === 1 && l === 3) || (i === 4 && l > 2 && l < 5) || (i === 2 && l === 2); m.add(mesh(box(w * (l % 3 === 2 ? 0.8 : 1.35), 0.09, 0.03, 0.03), hid ? glowMat("#ffb300", 1.7) : toy(i === 2 ? "#b9b0ee" : "#5b4f86", { rim: 0 }), l % 3 === 2 ? -w * 0.27 : 0, 3.1 - l * 0.38, 0.14, { cast: false })); }
    m.position.set(PADS.faces[0] + Math.sin(a) * 9.4, 0, PADS.faces[1] + 6.4 - Math.cos(a) * 9.4); m.rotation.y = -a; scene.add(m); mirrors.push(m);
  }

  // bell tower for the fire drill
  const tower = new T.Group(), bell = new T.Group();
  tower.add(mesh(box(3.2, 0.5, 3.2, 0.12), toy("#8f7fb8"), 0, 0.2, 0)); for (let i = 0; i < 4; i++) tower.add(mesh(box(2.5 - i * 0.14, 1.25, 2.5 - i * 0.14, 0.12), toy(i % 2 ? "#ffeccd" : "#d8405a", { rim: 0.4 }), 0, 1.05 + i * 1.22, 0));
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) tower.add(mesh(cyl(0.11, 0.13, 2.1, 10), WOOD(), x * 0.92, 6.35, z * 0.92)); tower.add(mesh(box(2.5, 0.22, 2.5, 0.08), WOOD(), 0, 5.35, 0), mesh(new T.ConeGeometry(2.1, 1.6, 4), toy("#7a4bb0", { rim: 0.4 }), 0, 8.15, 0, { rot: [0, 0.785, 0] }), mesh(ball(0.2, 14), GOLD(), 0, 9.05, 0), mesh(box(0.8, 1.35, 0.2, 0.3), DARKWOOD(), 0, 0.95, 1.22));
  bell.add(mesh(new T.LatheGeometry([[0, 0], [0.22, -0.02], [0.36, -0.2], [0.42, -0.6], [0.52, -0.85], [0.66, -0.98], [0.6, -1.02]].map(([x, y]) => new T.Vector2(x, y)), 28), toy("#ffb931", { rim: 0.8, side: T.DoubleSide })), mesh(ball(0.13, 12), DARKWOOD(), 0, -1.02, 0)); bell.position.set(0, 7.2, 0); tower.add(bell);
  tower.position.set(PADS.drill[0] + 0.6, 0, PADS.drill[1] - 2.6); tower.rotation.y = -0.35; scene.add(tower);
  const drillLamps = []; { const p = V(PADS.drill[0] - 6, 4.6, PADS.drill[1] - 1.6), q = V(PADS.drill[0] - 0.6, 5.6, PADS.drill[1] - 1.4), m = p.clone().lerp(q, 0.5); m.y -= 1; const cv = new T.CatmullRomCurve3([p, m, q]); scene.add(mesh(new T.TubeGeometry(cv, 24, 0.02, 5), DARKWOOD()), mesh(cyl(0.1, 0.14, 5, 10), WOOD(), p.x, 2.3, p.z)); for (let i = 0; i < 8; i++) { const o = cv.getPoint((i + 0.7) / 8.6), mat = glowMat("#8a7bd8", 0.8), l = group(mesh(ball(0.24, 16), mat, 0, -0.34, 0, { scale: [0.9, 1.15, 0.9], cast: false }), mesh(cyl(0.12, 0.16, 0.08, 12), GOLD(), 0, -0.07, 0), mesh(cyl(0.14, 0.1, 0.07, 12), GOLD(), 0, -0.62, 0)); l.position.copy(o); l.userData.swing = i; scene.add(l); swinging.push(l); drillLamps.push(mat); } }

  // the giant cage
  const cage = new T.Group(), bars = GOLD(), R = 2.7; cage.add(mesh(cyl(3.2, 3.5, 0.55, 40), toy("#7a4bb0", { rim: 0.4 }), 0, 0.25, 0), mesh(cyl(2.95, 2.95, 0.2, 40), toy("#ffeccd"), 0, 0.6, 0)); for (const y of [0.85, 3.2, 5.2]) cage.add(mesh(new T.TorusGeometry(R, 0.085, 10, 60), bars, 0, y, 0, { rot: [1.57, 0, 0] }));
  for (let i = 0; i < 18; i++) { const a = (i / 18) * 6.283 + 0.175, gap = Math.abs(a - 1.57) < 0.4; const x = Math.cos(a) * R, z = Math.sin(a) * R; if (!gap) cage.add(mesh(cyl(0.05, 0.05, 4.4, 8), bars, x, 3, z)); cage.add(mesh(new T.TubeGeometry(new T.CatmullRomCurve3([V(x, 5.2, z), V(x * 0.86, 6.5, z * 0.86), V(x * 0.45, 7.4, z * 0.45), V(0, 7.7, 0)]), 14, 0.05, 6), bars)); }
  cage.add(mesh(ball(0.3, 18), bars, 0, 7.85, 0), mesh(new T.TorusGeometry(0.4, 0.07, 8, 26), bars, 0, 8.45, 0), mesh(cyl(0.07, 0.07, 2, 10), WOOD(), 0, 1.95, 0, { rot: [0, 0, 1.57] }), mesh(cyl(0.025, 0.025, 5.6, 6), bars, -0.95, 4.7, 0), mesh(cyl(0.025, 0.025, 5.6, 6), bars, 0.95, 4.7, 0));
  const door = new T.Group(); door.add(mesh(new T.TorusGeometry(0.08, 0.04, 6, 12), bars, 1.9, 0, 0.05)); for (let i = 0; i < 4; i++) door.add(mesh(cyl(0.045, 0.045, 2.35, 8), bars, 0.25 + i * 0.5, 0, 0)); for (const y of [-1.15, 1.15]) door.add(mesh(cyl(0.06, 0.06, 2, 8), bars, 1, y, 0, { rot: [0, 0, 1.57] })); door.position.set(-1.02, 2.05, 2.52); cage.add(door); cage.position.set(PADS.lab[0], 0, PADS.lab[1] - 1.6); scene.add(cage);

  // clouds, flying mail, leaves, fireflies
  const cloudGeo = strip(T.mergeGeometries([blob(2, 0, 0, 0, 0.75), blob(1.5, 2, -0.2, 0.3, 0.75), blob(1.4, -2, -0.25, 0, 0.75), blob(1.1, 3.4, -0.4, 0, 0.75)].map(strip))), clouds = []; for (let i = 0; i < 11; i++) { const c = mesh(cloudGeo, toy("#ffd9dc", { rim: 0.5, emissive: "#8a4a8f", emissiveIntensity: 0.35 }), rnd(-75, 75), rnd(17, 30), rnd(-80, -18), { cast: false, receive: false, scale: rnd(1, 2.3) }); c.rotation.y = rnd(-0.5, 0.5); clouds.push(c); scene.add(c); }
  const flock = new T.InstancedMesh(envGeo, toy("#ffffff", { side: T.DoubleSide, rim: 0.4, emissive: "#ff9a55", emissiveIntensity: 0.18, vertexColors: true }), 34); flock.instanceMatrix.setUsage(T.DynamicDrawUsage); flock.frustumCulled = false; scene.add(flock);
  const mail = Array.from({ length: 34 }, () => ({ t: rnd(), s: rnd(0.012, 0.022), o: V(rnd(-2.6, 2.6), rnd(-1.6, 1.6), rnd(-2.6, 2.6)), k: rnd(0.7, 1.3) })), route = new T.CatmullRomCurve3([V(-70, 24, -60), V(-34, 17, -34), V(-8, 11, -22), V(14, 9.5, -24), V(38, 16, -36), V(80, 28, -62)]);
  const leafN = 90, leaves = new T.InstancedMesh(new T.PlaneGeometry(0.2, 0.13), toy("#ffffff", { side: T.DoubleSide, rim: 0 }), leafN); leaves.frustumCulled = false; const lf = Array.from({ length: leafN }, (_, i) => { leaves.setColorAt(i, C(pick(["#ff7a2e", "#e8443a", "#ffc23d", "#f2587a"]))); return { x: rnd(-12, 12), y: rnd(0, 8), z: rnd(-10, 8), p: rnd(0, 6) }; }); scene.add(leaves);
  const flyN = 170, fp = new Float32Array(flyN * 3), fr = new Float32Array(flyN); for (let i = 0; i < flyN; i++) { const p = pick(Object.values(PADS)), x = p[0] + rnd(-13, 13), z = p[1] + rnd(-11, 11); fp.set([x, height(x, z) + rnd(0.5, 4), z], i * 3); fr[i] = rnd(); }
  const flyGeo = new T.BufferGeometry(); flyGeo.setAttribute("position", new T.BufferAttribute(fp, 3)); flyGeo.setAttribute("aR", new T.BufferAttribute(fr, 1));
  const px = { value: 1 }; scene.add(new T.Points(flyGeo, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { ...shared, uPx: px }, vertexShader: "attribute float aR; varying float vA; uniform float uTime,uNight,uPx; void main(){ vec3 p=position; p.x+=sin(uTime*.5+aR*40.)*.8; p.y+=sin(uTime*.7+aR*70.)*.45; p.z+=cos(uTime*.4+aR*50.)*.8; vA=(.35+.65*sin(uTime*(1.+aR*2.)+aR*90.))*mix(.55,1.,uNight); vec4 m=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*m; gl_PointSize=uPx*(60.+50.*aR)/-m.z; }", fragmentShader: "varying float vA; void main(){ float d=length(gl_PointCoord-.5); float a=smoothstep(.5,0.,d); gl_FragColor=vec4(vec3(1.,.72,.25)*2.2,a*a*max(vA,0.)); }" })));

  /* ---------------- the canary and its behaviour */
  const bird = makeBird(); bird.root.traverse((o) => { if (o.isMesh) o.receiveShadow = false; }); scene.add(bird.root);
  const b = { pos: V(0, 2.95, 0), yaw: 0, from: V(0, 0, 0), to: V(0, 0, 0), t: 1, dur: 1, lift: 0, toYaw: 0, fromYaw: 0, flap: 0, puff: 0, puffTo: 0, hop: 0, joy: 0, spin: 0, spinV: 0, held: false, blink: 2, look: new T.Vector2(), route: null, wide: 0 };
  const X = PADS.xray, L = PADS.lab;
  const PLACES = {
    home: { cam: V(-1.5, 3.5, 9.6), look: V(-2.5, 3.35, 0), bird: V(0.02, 2.98, 0.1), yaw: -0.3, tall: { look: V(0, 2.9, 0), cam: V(0.3, 3.5, 9.3) }, shift: 0, tallShift: 0.12 },
    xray: { cam: V(X[0] + 1.8, 5.2, X[1] + 20.5), look: V(X[0] + 0.9, 4.5, X[1] - 2), bird: V(X[0] + 5.5, 2.32, X[1] + 0.6), yaw: -0.5, shift: 0.235, tallShift: 0.27 },
    faces: { cam: V(PADS.faces[0] - 0.4, 4.4, PADS.faces[1] + 14.6), look: V(PADS.faces[0], 2.3, PADS.faces[1] - 2), bird: V(PADS.faces[0] + 0.2, 0.16, PADS.faces[1] + 1.8), yaw: 0.1, shift: 0.29, tallShift: 0.27 },
    drill: { cam: V(PADS.drill[0] - 3, 5.4, PADS.drill[1] + 19.5), look: V(PADS.drill[0] - 1.8, 5.1, PADS.drill[1] - 2), bird: V(PADS.drill[0] - 2.9, 2.32, PADS.drill[1] + 1.4), yaw: 0.25, shift: 0.24, tallShift: 0.27 },
    lab: { cam: V(L[0] + 1.6, 4.9, L[1] + 18), look: V(L[0] + 0.6, 4.2, L[1] - 1.6), bird: V(L[0], 2.1, L[1] - 1.6), yaw: 0.05, shift: 0.24, tallShift: 0.27 },
  };
  let place = "home", mood = "calm", night = 0, nightTo = 0, reveal = 0, revealTo = 0, bellSwing = 0, doorOpen = 0, doorTo = 0, danger = 0;
  function flyTo(p, yaw, dur = 1.6, lift = 2.2) { b.from.copy(b.pos); b.to.copy(p); b.fromYaw = b.yaw; b.toYaw = yaw; b.t = 0; b.dur = dur; b.lift = lift; b.route = null; if (calm) { b.t = 1; b.pos.copy(p); b.yaw = yaw; } }
  function flyRoute(points, yaw, dur, wide = 0) { if (calm) return flyTo(points.at(-1), yaw); b.route = new T.CatmullRomCurve3([b.pos.clone(), ...points]); b.fromYaw = b.yaw; b.toYaw = yaw; b.t = 0; b.dur = dur; b.wide = wide; }

  const stage = makeStage(scene, {
    house: envelopeHouse(3.8, 2.7, "#ffe9c9", "#3f8f8a", "#d8405a"), envelope: mesh(envGeo, envMat), calm,
    bird: { at: b.pos, fly: (points, yaw, seconds) => flyRoute(points, yaw, seconds) }, mood: (m) => setMood(m), cageDoor: (open) => { doorTo = open ? 1 : 0; },
  });

  /* ---------------- camera */
  const cam = { pos: V(24, 26, 52), look: V(0, 0, -6), shift: 0, from: V(0, 0, 0), fromLook: V(0, 0, 0), fromShift: 0, t: 1, dur: 2.4 }, ptr = new T.Vector2(), ptrS = new T.Vector2();
  let W = 1, H = 1, intro = null, wipe = 0;
  const target = (n = place) => { if (n === "lab") return stage.shot(W / H); const p = PLACES[n], tall = W / H < 0.85; const o = tall && p.tall ? p.tall : p, look = o.look.clone(), c = o.cam.clone(); if (!tall && n === "home" && W / H < 1.35) { look.x = -1.4; c.z = 12; } return { c, look, shift: tall ? p.tallShift : p.shift }; };
  function goCam(dur = 2.4) { cam.from.copy(cam.pos); cam.fromLook.copy(cam.look); cam.fromShift = cam.shift; cam.t = calm ? 1 : 0; cam.dur = dur; }
  const SHOTS = [
    { d: 4.4, a: [V(30, 25, 50), V(2, 1, -8)], b: [V(12, 15, 38), V(0, 3, -10)] },
    { d: 4.4, a: [V(X[0] + 4.6, 5.6, X[1] + 8.6), V(X[0] + 0.4, 4.9, X[1] - 2)], b: [V(X[0] + 1.8, 4.3, X[1] + 7), V(X[0], 4.2, X[1] - 2)], begin() { b.pos.set(X[0] + 4.4, 6.6, X[1] + 0.6); flyRoute([V(X[0] - 2, 5.8, X[1] + 0.2), V(X[0] + 1.6, 4.6, X[1] + 0.4), V(X[0] + 2.9, 3.5, X[1] + 0.8)], -0.2, 3.6, 1); night = 0.75; nightTo = 0.75; reveal = revealTo = 0; shared.uHidden.value = 1; }  },
    { d: 4.2, a: [V(8, 6.4, 19), V(0, 3, 0)], b: null, begin() { b.pos.set(-6, 7.4, 8); flyRoute([V(-3, 5, 3), V(-0.6, 4.2, 0.6), PLACES.home.bird.clone()], PLACES.home.yaw, 2.6, 0); nightTo = revealTo = 0; } },
  ];
  function shot(i) { intro = { i, t: 0 }; const s = SHOTS[i]; s.begin?.(); cam.pos.copy(s.a[0]); cam.look.copy(s.a[1]); cam.shift = 0; onShot(i); }
  function endIntro() { if (!intro) return; intro = null; wipe = 0; revealTo = 0; nightTo = mood === "danger" ? 1 : 0; goCam(1.2); if (b.t >= 1 || place !== "home") flyTo(PLACES[place].bird, PLACES[place].yaw, 1.2); onIntroEnd(); }

  /* ---------------- drawing, with quality steps for slower computers */
  let level = innerWidth < 700 ? 1 : 0;
  const target0 = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 4 }), composer = new T.EffectComposer(renderer, target0);
  const bloom = new T.UnrealBloomPass(new T.Vector2(4, 4), 0.42, 0.75, 0.86);
  const blurShader = (dir) => ({ uniforms: { tDiffuse: { value: null }, uD: { value: new T.Vector2() }, uF: { value: new T.Vector2(0.5, 0.3) }, uA: { value: 1 } }, vertexShader: "varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: `varying vec2 vUv; uniform sampler2D tDiffuse; uniform vec2 uD,uF; uniform float uA; void main(){ float k=smoothstep(uF.y,uF.y+.34,abs(vUv.y-uF.x))*uA; vec2 s=uD*k; vec4 c=texture2D(tDiffuse,vUv)*.2; c+=(texture2D(tDiffuse,vUv+s)+texture2D(tDiffuse,vUv-s))*.17; c+=(texture2D(tDiffuse,vUv+s*2.)+texture2D(tDiffuse,vUv-s*2.))*.12; c+=(texture2D(tDiffuse,vUv+s*3.)+texture2D(tDiffuse,vUv-s*3.))*.07; c+=(texture2D(tDiffuse,vUv+s*4.)+texture2D(tDiffuse,vUv-s*4.))*.04; gl_FragColor=c; } // ${dir}` });
  const bh = new T.ShaderPass(blurShader("h")), bv = new T.ShaderPass(blurShader("v"));
  const grade = new T.ShaderPass({ uniforms: { tDiffuse: { value: null }, uNight: shared.uNight, uTime: shared.uTime, uWipe: { value: 0 }, uDanger: { value: 0 } }, vertexShader: "varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: `varying vec2 vUv; uniform sampler2D tDiffuse; uniform float uNight,uTime,uWipe,uDanger; ${GLSL_NOISE} void main(){ vec3 c=texture2D(tDiffuse,vUv).rgb; float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,1.13); c+=vec3(.035,.0,.06)*(1.-smoothstep(0.,.45,l)); vec2 q=vUv-.5; float v=smoothstep(.95,.28,length(q*vec2(1.,1.12))); c*=mix(.5,1.,v); c+=vec3(.5,.03,.02)*uDanger*(1.-v)*.22; c+=(h21(vUv*900.+fract(uTime)*7.)-.5)*.009;
      float y=1.-vUv.y, e=uWipe<1.?uWipe*1.1:(uWipe-1.)*1.1, side=uWipe<1.?step(y,e):step(e,y); if(uWipe>0.&&uWipe<2.){ c=mix(c,vec3(.035,.02,.11),side); float g=exp(-abs(y-e)*46.); c+=vec3(.45,.75,1.)*g*1.6+vec3(1.,.8,.3)*exp(-abs(y-e)*300.)*1.5; } gl_FragColor=vec4(c,1.); }` });
  composer.addPass(new T.RenderPass(scene, camera)); composer.addPass(bloom); composer.addPass(bh); composer.addPass(bv); composer.addPass(grade); composer.addPass(new T.OutputPass());
  function applyLevel() {
    const ratio = Math.min(devicePixelRatio || 1, [1.6, 1.15, 0.85, 0.65][level]); renderer.setPixelRatio(ratio); composer.setPixelRatio(ratio); renderer.setSize(W, H, false); composer.setSize(W, H);
    px.value = ratio * H / 720; bh.enabled = bv.enabled = level < 2; bloom.enabled = level < 3; grass.count = Math.round(placed * [1, 0.7, 0.45, 0.25][level]); setCoat(bird, [FULL_COAT, 11, 7, 1][level]);
    bh.uniforms.uD.value.set(1.7 / W, 0); bv.uniforms.uD.value.set(0, 1.7 / H);
    if (level > 1 && sun.shadow.mapSize.x > 1024) { sun.shadow.mapSize.set(1024, 1024); sun.shadow.map?.dispose(); sun.shadow.map = null; }
  }
  function resize() { W = Math.max(1, canvas.clientWidth); H = Math.max(1, canvas.clientHeight); camera.aspect = W / H; camera.fov = W / H < 0.85 ? 58 : 2 * T.MathUtils.radToDeg(Math.atan(0.3443 * Math.max(1, 1.3 / (W / H)))); if (cam.t >= 1 && !intro) { const g = target(); cam.pos.copy(g.c); cam.look.copy(g.look); cam.shift = g.shift; } applyLevel(); if (calm) draw(0); }

  const tmp = V(0, 0, 0), q = V(0, 0, 0), tmp2 = V(0, 0, 0);
  function cheer() { b.joy = 1.4; b.hop = 1.1; if (b.t >= 1) b.spinV = 9; if (calm) draw(0); }
  let rest = 9;
  function stepBird(dt, time) {
    // at home the canary sometimes flies a small round
    if (place === "home" && !intro && !calm && b.t >= 1 && !b.held && (rest -= dt) < 0) { rest = 16; flyRoute([V(1.9, 3.7, -0.4), V(0.9, 4.0, -2.8), V(-1.5, 3.6, -1.6), PLACES.home.bird.clone()], PLACES.home.yaw, 3.8); }
    if (!b.held) { b.spin += b.spinV * dt; b.spinV *= Math.exp(-dt * 1.6); if (Math.abs(b.spinV) < 0.6) { b.spin = Math.atan2(Math.sin(b.spin), Math.cos(b.spin)); b.spin *= Math.exp(-dt * 1.8); } }
    let flying = b.t < 1;
    if (flying) {
      b.t = Math.min(1, b.t + dt / b.dur); const e = ease(b.t); tmp.copy(b.pos);
      if (b.route) b.route.getPoint(e, b.pos); else { b.pos.lerpVectors(b.from, b.to, e); b.pos.y += Math.sin(e * Math.PI) * b.lift; }
      q.copy(b.pos).sub(tmp); const go = Math.atan2(q.x, q.z), mix = b.wide ? 0.25 : Math.sin(e * Math.PI) * 0.85; b.yaw = lerp(lerp(b.fromYaw, b.toYaw, e), go, b.wide ? 0 : mix * 0.7); if (b.t >= 1) b.hop = 0.6;
    }
    b.flap += (((flying ? 1 : 0) - b.flap) * Math.min(1, dt * 9));
    b.puff += (b.puffTo - b.puff) * Math.min(1, dt * 7); b.hop = Math.max(0, b.hop - dt * 1.6);
    const idle = Math.sin(time * 2.1), hop = Math.abs(Math.sin(b.hop * 9)) * b.hop * 0.55, sq = 1 + idle * 0.014 - (b.hop > 0 ? Math.cos(b.hop * 18) * b.hop * 0.09 : 0);
    bird.root.position.copy(b.pos); bird.root.position.y += 0.1 + hop + b.flap * Math.sin(time * 15) * 0.06; bird.root.rotation.y = b.yaw + b.spin;
    bird.body.scale.set((1 + b.puff * 0.1) * (2 - sq), sq * (1 + b.puff * 0.05), (1 + b.puff * 0.1) * (2 - sq));
    b.look.lerp(ptrS, Math.min(1, dt * 4)); b.joy = Math.max(0, b.joy - dt * 0.7);
    b.blink -= dt; const lid = b.blink < 0.13 ? Math.abs(b.blink - 0.065) / 0.065 : 1; if (b.blink < 0) b.blink = 1.6 + Math.random() * 3.4;
    poseBird(bird, { time, flap: b.flap, puff: b.puff, look: b.look, lid, joy: Math.min(1, b.joy * 2), headTurn: clamp(b.look.x * 0.6 - (b.yaw + b.spin) * 0.35, -0.75, 0.75) });
    bird.lamp.getWorldPosition(tmp); tmp.y -= 0.4; lanternLight.position.copy(tmp).add(q.set(0.25, 0.05, 0.75)); shared.uLantern.value.copy(tmp);
  }
  function stepCamera(dt, time) {
    if (intro) {
      const s = SHOTS[intro.i]; intro.t += dt; const u = clamp(intro.t / s.d, 0, 1), g = target("home"), to = s.b || [g.c, g.look], e = s.b ? u : ease(u); cam.pos.lerpVectors(s.a[0], to[0], e); cam.look.lerpVectors(s.a[1], to[1], e); cam.shift = s.b ? 0 : g.shift * e;
      if (intro.i === 1 && intro.t > 1.5) revealTo = 1; const left = s.d - intro.t; wipe = left < 0.5 && intro.i < 2 ? 1 - Math.max(0, left) / 0.5 : intro.t < 0.5 && intro.i > 0 ? 1 + intro.t / 0.5 : 0;
      if (intro.t >= s.d) { if (intro.i < 2) shot(intro.i + 1); else { intro = null; wipe = 0; cam.t = 1; onIntroEnd(); } }
    } else if (cam.t < 1) { cam.t = Math.min(1, cam.t + dt / cam.dur); const e = ease(cam.t), g = target(); cam.pos.lerpVectors(cam.from, g.c, e); cam.pos.y += Math.sin(e * Math.PI) * Math.min(7, cam.from.distanceTo(g.c) * 0.16); cam.look.lerpVectors(cam.fromLook, g.look, e); cam.shift = lerp(cam.fromShift, g.shift, e); }
    else if (place === "lab") { const g = target(), k = calm ? 1 : Math.min(1, dt * (W / H < 0.85 ? 6 : 3)); cam.pos.lerp(g.c, k); cam.look.lerp(g.look, k); cam.shift = g.shift; }
    ptrS.lerp(ptr, Math.min(1, dt * 3)); camera.position.copy(cam.pos); camera.position.x += ptrS.x * 0.45 + Math.sin(time * 0.23) * 0.12; camera.position.y += ptrS.y * 0.22 + Math.sin(time * 0.31) * 0.07; camera.lookAt(cam.look);
    camera.setViewOffset(W, H, 0, cam.shift * H, W, H); const fy = 0.5 + cam.shift; bh.uniforms.uF.value.set(fy, 0.17); bv.uniforms.uF.value.set(fy, 0.17); bh.uniforms.uA.value = bv.uniforms.uA.value = intro ? 0.8 : 1;
    sun.target.position.copy(cam.look).setY(0); sun.position.copy(sun.target.position).add(q.set(-36, 27, -22));
  }
  function draw(dt) {
    const time = (shared.uTime.value += dt); night += (nightTo - night) * Math.min(1, dt * 2.2 || 1); reveal += (revealTo - reveal) * Math.min(1, dt * 1.6 || 1); doorOpen += (doorTo - doorOpen) * Math.min(1, dt * 4 || 1); const dn = mood === "danger" ? 1 : 0; danger += (dn - danger) * Math.min(1, dt * 3 || 1);
    shared.uNight.value = night; shared.uReveal.value = reveal; grade.uniforms.uWipe.value = wipe; grade.uniforms.uDanger.value = danger;
    scene.fog.color.lerpColors(DAY.fog, NIGHT.fog, night); hemi.color.lerpColors(DAY.sky, NIGHT.sky, night); hemi.groundColor.lerpColors(DAY.ground, NIGHT.ground, night); sun.color.lerpColors(DAY.sun, NIGHT.sun, night); shared.uRim.value.lerpColors(DAY.rim, NIGHT.rim, night); sun.intensity = lerp(6.4, 1.7, night); hemi.intensity = lerp(1.75, 1.6, night); face.intensity = lerp(0.7, 0.45, night);
    const flick = 1 + Math.sin(time * 11) * 0.04 + Math.sin(time * 23) * 0.03; lanternLight.intensity = lerp(3.5, 15, night) * flick; lanternLight.color.set("#ffb648").lerp(q2, danger * 0.75); bird.flame.color.set("#ffd268").lerp(q2, danger * 0.6).multiplyScalar(lerp(1.5, 2.1, night) * flick); homeLight.intensity = lerp(10, 24, night);
    for (const m of bulbs) m.color.set("#ffcf70").multiplyScalar(lerp(1.5, 3, night) * (0.96 + 0.04 * Math.sin(time * 9)));
    stage.step(dt, time); stepBird(dt, time); stepCamera(dt, time);
    for (const s of swinging) s.rotation.z = Math.sin(time * 1.6 + s.userData.swing) * 0.13;
    bellSwing = Math.max(0, bellSwing - dt * 0.35); bell.rotation.z = Math.sin(time * 5.4) * bellSwing * 0.8 + Math.sin(time * 0.9) * 0.03; door.rotation.y = -doorOpen * 2.1;
    clouds.forEach((c, i) => { c.position.x += dt * (0.25 + (i % 4) * 0.1); if (c.position.x > 95) c.position.x = -95; });
    mail.forEach((m, i) => { m.t = (m.t + dt * m.s) % 1; route.getPoint(m.t, tmp).add(m.o); dummy.position.copy(tmp); dummy.position.y += Math.sin(time * 1.5 + i) * 0.5; dummy.rotation.set(Math.sin(time * 5 + i) * 0.5, 0.5 + Math.sin(time * 0.8 + i) * 0.5, Math.sin(time * 1.3 + i) * 0.4); dummy.scale.setScalar(m.k); dummy.updateMatrix(); flock.setMatrixAt(i, dummy.matrix); }); flock.instanceMatrix.needsUpdate = true;
    lf.forEach((l, i) => { l.y -= dt * 0.55; if (l.y < 0) l.y = 8; dummy.position.set(cam.look.x + ((l.x + time * 0.7 + 12) % 24) - 12 + Math.sin(time + l.p) * 0.4, l.y + 0.05, cam.look.z + l.z + 3); dummy.rotation.set(time * 1.5 + l.p, time + l.p, l.p); dummy.scale.setScalar(1); dummy.updateMatrix(); leaves.setMatrixAt(i, dummy.matrix); }); leaves.instanceMatrix.needsUpdate = true;
    if (level > 0 || calm) renderer.shadowMap.autoUpdate = false; if (++tick % (level ? 3 : 1) === 0 || calm) renderer.shadowMap.needsUpdate = true;
    composer.render(dt);
  }
  const q2 = C("#ff4a2a"); let tick = 0;

  /* ---------------- loop: stops when hidden, slows down when the panels cover the valley */
  let last = 0, raf = 0, skip = 0, slow = 0, seen = 0, warm = 0, alive = true;
  function loop(now) {
    raf = requestAnimationFrame(loop);
    if (scrollY > innerHeight * 0.75 && ++skip % 4) return;
    const gap = Math.max(0, now - last) / 1000; last = now; if (scrollY < innerHeight * 0.5 && gap < 2) { seen++; slow += gap; if (slow > 1.4) { const fps = seen / slow; if (warm++ > 0 && fps < 27 && level < 3) { level = Math.min(3, level + (fps < 13 ? 2 : 1)); applyLevel(); warm = 0; } seen = slow = 0; } }
    draw(Math.min(gap, 0.05));
  }
  const run = () => { cancelAnimationFrame(raf); if (!document.hidden && !calm && alive) { last = performance.now(); seen = slow = warm = 0; raf = requestAnimationFrame(loop); } };
  document.addEventListener("visibilitychange", run); addEventListener("resize", resize);
  addEventListener("pointermove", (e) => ptr.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), { passive: true });
  const ray = new T.Raycaster(), aim = new T.Vector2(), hull = new T.Sphere();
  const onBird = (e) => { if (scrollY > innerHeight * 0.6 || intro || e.target.closest?.("a,button,input,select,textarea,label,summary,.panel,.views,dialog,.top")) return false; aim.set((e.clientX / innerWidth) * 2 - 1, 1 - ((e.clientY + 0) / innerHeight) * 2); ray.setFromCamera(aim, camera); hull.set(tmp2.copy(b.pos).setY(b.pos.y + 1.25), 1.35); return ray.ray.intersectsSphere(hull); };
  let grab = null;
  addEventListener("pointerdown", (e) => { if (!onBird(e)) return; grab = { x: e.clientX, last: e.clientX, moved: 0 }; b.held = true; b.spinV = 0; e.preventDefault(); });
  addEventListener("pointermove", (e) => { if (!grab) { document.body.classList.toggle("on-bird", e.pointerType === "mouse" && onBird(e)); return; } const d = e.clientX - grab.last; grab.last = e.clientX; grab.moved += Math.abs(d); b.spin += d * 0.012; b.spinV = d * 0.5; if (calm) draw(0); });
  for (const n of ["pointerup", "pointercancel"]) addEventListener(n, () => { if (!grab) return; if (grab.moved < 6) cheer(); b.held = false; grab = null; });
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); alive = false; cancelAnimationFrame(raf); canvas.classList.remove("ready"); });

  function setMood(m) {
    mood = m; b.puffTo = m === "danger" ? 1 : m === "warning" ? 0.35 : 0; if (m === "clear" || m === "calm") b.hop = 1; const on = place === "xray" || place === "home"; nightTo = intro ? nightTo : m === "danger" ? 1 : m === "warning" ? 0.35 : 0;
    if (on) { shared.uHidden.value = m === "clear" || m === "warning" ? 0 : 1; revealTo = m === "danger" ? 1 : 0; } if (calm) draw(0);
  }
  const api = {
    place(n) { if (!PLACES[n] || (n === place && !intro)) return; place = n; if (intro) { intro = null; wipe = 0; onIntroEnd(); } setMood("calm"); revealTo = 0; doorTo = 0; stage.reset(true); flyTo(PLACES[n].bird, PLACES[n].yaw, 2.1, 4.5); goCam(); if (n === "drill") bellSwing = 0.5; if (calm) draw(0); },
    scan() { if (place !== "xray" || intro) return; shared.uHidden.value = 1; revealTo = 0; b.puffTo = 0; mood = "calm"; nightTo = 0.6; const z = X[1] - 0.6; flyRoute([V(X[0] - 1.8, 6, z), V(X[0] + 1.6, 5, z), V(X[0] - 1.8, 3.9, z), V(X[0] + 1.6, 3.1, z), PLACES.xray.bird.clone()], PLACES.xray.yaw, 2.6, 1); },
    mood: setMood,
    /** "reset", "rule:on", "rule:off", "safe", "leak", or one step of a run, see replay.js */
    lab(what) {
      if (place !== "lab") return;
      if (what === "busy") return !calm && (b.t < 1 || stage.busy());
      if (what === "reset") { doorTo = 0; setMood("calm"); stage.reset(); if (b.t < 1 || b.pos.distanceTo(PLACES.lab.bird) > 0.3) flyRoute([V(L[0] + 1.5, 5.4, L[1] + 4), V(L[0], 2.5, L[1] + 2.4), PLACES.lab.bird.clone()], PLACES.lab.yaw, 1.5); }
      else if (what.startsWith("rule:")) stage.rule(what === "rule:on");
      else if (what === "safe") { setMood("clear"); b.joy = 2.4; b.hop = 1.1; stage.cheer(); }
      else if (what === "leak") setMood("danger");
      else { if (mood !== "calm") setMood("calm"); stage.act(what); }
      if (calm) { draw(0); draw(0); }
    },
    drill(n) { bellSwing = 1; drillLamps.forEach((m, i) => m.color.set(i < n ? "#ff5a3a" : "#7de0a8").multiplyScalar(2.2)); setMood(n ? "warning" : "clear"); },
    skip: endIntro, intro() { if (!calm && place === "home") shot(0); else onIntroEnd(); }, get level() { return level; }, get busy() { return !!intro; },
  };
  const g = target(); cam.pos.copy(g.c); cam.look.copy(g.look); cam.shift = g.shift; b.pos.copy(PLACES.home.bird); b.yaw = PLACES.home.yaw;
  resize(); draw(0.001); onReady(); run();
  return api;
}
const swinging = [];
