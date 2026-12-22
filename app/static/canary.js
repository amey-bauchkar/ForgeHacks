// The canary: our own character, built from simple shapes in code. Its soft coat is many thin layers with small holes.
import * as T from "/static/vendor/three.bundle.min.js";
import { GOLD, NAVY, V, ball, box, clamp, cyl, glowMat, group, lerp, mesh, toy } from "/static/toybox.js";

const LAYERS = 15;

/** Yellow plumage. `paint` is shader code that colours the coat from the position on the body. */
function coat(geometry, paint, { length = 0.075, cells = [150, 74] } = {}) {
  const m = toy("#ffffff", {
    rim: 0.5,
    pre: "varying vec2 vFu; varying float vFh; varying vec3 vFo; //Vvarying vec2 vFu; varying float vFh; varying vec3 vFo;",
    vertex: `vFh=float(gl_InstanceID)/${LAYERS - 1}.; vFu=uv; vFo=position; transformed+=normal*vFh*${length.toFixed(3)}; transformed.y-=vFh*vFh*${(length * 0.42).toFixed(4)}; transformed.x+=sin(uTime*1.6+position.y*5.)*vFh*vFh*.008;`,
    tint: `vec2 g=vFu*vec2(${cells[0]}.,${cells[1]}.); g.y+=7.*h21(vec2(floor(g.x),1.3)); vec2 id=floor(g), fc=fract(g)-.5; float hr=h21(id+3.7), far=fwidth(vFu.y*${cells[1]}.);
      if(vFh>0.&&(length(fc)*2.>1.25*(1.-vFh*.72)||vFh>.42+.58*hr||far>1.05-.75*vFh)) discard;
      vec3 p=vFo, col=vec3(1.,.62,.045); ${paint} diffuseColor.rgb*=col*mix(.74,1.13,vFh)*(.92+.16*hr);`,
  });
  const im = new T.InstancedMesh(geometry, m, LAYERS), id = new T.Matrix4();
  for (let i = 0; i < LAYERS; i++) im.setMatrixAt(i, id);
  im.castShadow = true;
  im.frustumCulled = false;
  return im;
}

/** One flat, slightly curved feather that starts at the origin and points down. */
function feather(length, width, bend = 0.12) {
  const s = new T.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(width * 0.75, -length * 0.1, width * 0.72, -length * 0.8, 0, -length);
  s.bezierCurveTo(-width * 0.72, -length * 0.8, -width * 0.75, -length * 0.1, 0, 0);
  const g = new T.ExtrudeGeometry(s, { depth: 0.018, bevelEnabled: true, bevelSize: 0.022, bevelThickness: 0.022, bevelSegments: 3, curveSegments: 14 });
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + bend * (p.getY(i) / length) ** 2 - 0.35 * (p.getX(i) ** 2) / width);
  g.computeVertexNormals();
  return g;
}

function beak(r, long, drop) {
  const g = ball(r, 28), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = clamp(p.getZ(i) / r, 0, 1);
    p.setXYZ(i, p.getX(i) * (1 - 0.62 * t * t), p.getY(i) * (1 - 0.45 * t) - drop * t * t, p.getZ(i) * (1 + long * t));
  }
  g.computeVertexNormals();
  return g;
}

const PROFILE = [[0, 0], [0.34, 0.02], [0.58, 0.14], [0.71, 0.38], [0.69, 0.66], [0.57, 0.92], [0.4, 1.1], [0, 1.2]];
const bodyCurve = new T.CatmullRomCurve3(PROFILE.map(([x, y]) => V(x, y, 0))).getPoints(40);
const radiusAt = (y) => { for (let i = 1; i < bodyCurve.length; i++) if (bodyCurve[i].y >= y) return lerp(bodyCurve[i - 1].x, bodyCurve[i].x, (y - bodyCurve[i - 1].y) / Math.max(1e-6, bodyCurve[i].y - bodyCurve[i - 1].y)); return 0; };

export function makeBird() {
  const root = new T.Group(), body = new T.Group(), head = new T.Group();
  root.add(body);
  const orange = toy("#ff7626", { rim: 0.45 }), leather = toy("#a3452e", { rim: 0.3 }), leatherDark = toy("#7c2f26");
  const gold = toy("#ffb81c", { rim: 0.5 }), amber = toy("#f08a12", { rim: 0.45 }), cream = toy("#ffe9a8", { rim: 0.4 });
  const black = new T.MeshStandardMaterial({ color: "#120a20", roughness: 0.08, metalness: 0.1 }), white = new T.MeshBasicMaterial({ color: "#ffffff" });

  body.add(coat(new T.LatheGeometry(bodyCurve.map((p) => new T.Vector2(Math.max(0, p.x), p.y)), 64, Math.PI),
    "float ch=smoothstep(.62,.30,length((p-vec3(0.,.5,.62))*vec3(1.15,.95,.8))); col=mix(col,vec3(1.,.86,.50),ch); col=mix(col,vec3(.95,.42,.02),smoothstep(.34,.0,p.y)*.55*(1.-ch));", { length: 0.085, cells: [140, 46] }));

  // ---- head
  head.position.set(0, 1.0, 0.03);
  const R = 0.8, face = new T.Group();
  const headGeo = new T.SphereGeometry(R, 64, 44).rotateY(Math.PI).scale(1.05, 0.93, 0.98).translate(0, 0.52, 0);
  head.add(coat(headGeo, `vec3 q=vec3(abs(p.x),p.y,p.z); float bl=smoothstep(.23,.05,length((q-vec3(.55,.33,.56))*vec3(1.,1.35,1.))); col=mix(col,vec3(1.,.26,.13),bl*.72); col=mix(col,vec3(1.,.76,.16),smoothstep(.7,1.2,p.y)*.6); col=mix(col,vec3(1.,.82,.36),smoothstep(.34,.1,length((q-vec3(.0,.18,.74))*vec3(.8,1.2,1.)))*.6);`));
  const onHead = (az, el, k = 1) => V(Math.sin(az) * Math.cos(el) * R * 1.05 * k, 0.52 + Math.sin(el) * R * 0.93 * k, Math.cos(az) * Math.cos(el) * R * 0.98 * k);
  const eyes = [], brows = [];
  for (const s of [-1, 1]) {
    const eye = new T.Group();
    eye.add(mesh(ball(0.185, 32), black, 0, 0, 0, { scale: [0.86, 1.12, 0.55], cast: false }),
      mesh(ball(0.062, 16), white, 0.05, 0.085, 0.077, { scale: [1, 1.15, 0.5], cast: false }), mesh(ball(0.03, 12), white, -0.055, -0.07, 0.083, { scale: [1, 1, 0.5], cast: false }));
    eye.position.copy(onHead(s * 0.47, 0.0, 1.02)); eye.rotation.y = s * 0.47; face.add(eye); eyes.push(eye);
    const brow = mesh(new T.CapsuleGeometry(0.026, 0.13, 6, 12), amber, 0, 0, 0, { rot: [0, 0, Math.PI / 2], cast: false }), hold = group(brow);
    hold.position.copy(onHead(s * 0.45, 0.36, 1.1)); hold.rotation.set(-0.3, s * 0.45, 0); hold.userData.y = hold.position.y; face.add(hold); brows.push(hold);
  }
  const beakLow = new T.Group(); beakLow.position.set(0, 0.36, 0.76); beakLow.add(mesh(beak(0.12, 0.7, -0.01), toy("#c93f1b"), 0, -0.02, 0, { scale: [1.05, 0.55, 1] }));
  face.add(mesh(beak(0.165, 0.85, 0.045), orange, 0, 0.405, 0.76, { scale: [1.12, 0.66, 1] }), beakLow);
  head.add(face);
  // a tuft that peeks out under the cap
  for (let i = -1; i <= 1; i++) head.add(mesh(feather(0.3 - Math.abs(i) * 0.05, 0.13, 0.1), i ? gold : cream, i * 0.08 + 0.02, 1.13, 0.52, { rot: [-0.5, 0, i * 0.5], scale: 0.95 }));
  // postal cap, a little to one side
  const navy = NAVY(), cap = new T.Group(), crown = [[0, 0.3], [0.3, 0.3], [0.52, 0.25], [0.6, 0.15], [0.55, 0.06], [0.46, 0.02], [0.46, -0.12]].reverse().map(([x, y]) => V(x, y, 0));
  cap.add(mesh(new T.LatheGeometry(new T.CatmullRomCurve3(crown).getPoints(40).map((p) => new T.Vector2(Math.max(0, p.x), p.y)), 48), navy), mesh(cyl(0.474, 0.48, 0.09, 48), toy("#ffb01f", { rim: 0.6 }), 0, -0.055, 0), mesh(ball(0.045, 14), toy("#ffcf4a", { rim: 0.8 }), 0, 0.31, 0));
  const peak = new T.SphereGeometry(0.52, 36, 10, 0, Math.PI, 0.9, 0.42).scale(0.94, 0.42, 1.15);
  cap.add(mesh(peak, toy("#1d1840", { rim: 0.7, side: T.DoubleSide }), 0, -0.2, 0.2, { rot: [0.12, 0, 0] }));
  const badge = group(mesh(box(0.22, 0.15, 0.035, 0.02), cream), mesh(new T.CylinderGeometry(0.036, 0.036, 0.03, 16), toy("#d8405a"), 0, 0, 0.022, { rot: [1.57, 0, 0] }));
  badge.position.set(0, 0.105, 0.565); badge.rotation.x = -0.25; cap.add(badge);
  cap.position.set(0.05, 1.27, -0.09); cap.rotation.set(-0.12, 0, -0.13); cap.scale.set(1, 1.25, 1); head.add(cap);
  body.add(head);

  // ---- wings: three rows of real feathers, turning at the shoulder
  const wings = [-1, 1].map((s) => {
    const w = new T.Group(); w.position.set(s * 0.6, 0.84, 0);
    const side = new T.Group(); side.rotation.y = s * Math.PI / 2; w.add(side);        // the feathers face outwards
    const row = (n, y, len, wide, mat, spread, z, lift) => { for (let i = 0; i < n; i++) { const u = n > 1 ? i / (n - 1) - 0.5 : 0; side.add(mesh(feather(len * (1 - 0.22 * Math.abs(u + s * 0.25)), wide, 0.05), mat, u * spread, y, z + 0.012 * i * lift, { rot: [0, 0, u * 0.85] })); } };
    row(5, -0.2, 0.62, 0.17, amber, 0.34, 0.015, 1);
    row(4, -0.1, 0.5, 0.18, gold, 0.3, 0.065, 1);
    row(3, 0.01, 0.34, 0.2, cream, 0.22, 0.11, 1);
    side.add(mesh(ball(0.2, 20), gold, 0, -0.03, 0.05, { scale: [1.05, 0.85, 0.5] }));
    body.add(w); return w;
  });

  // ---- tail fan
  const tail = new T.Group(); tail.position.set(0, 0.36, -0.58);
  for (let i = -2; i <= 2; i++) tail.add(mesh(feather(0.62 - Math.abs(i) * 0.07, 0.19, 0.12), Math.abs(i) === 1 ? gold : amber, i * 0.05, 0, -0.012 * Math.abs(i), { rot: [2.05, 0, i * 0.3] }));
  body.add(tail);

  // ---- legs and wide toes
  const toe = beak(0.075, 1.1, 0.03);
  for (const s of [-1, 1]) {
    const f = group(mesh(cyl(0.045, 0.055, 0.24, 12), orange, 0, 0.03, 0), mesh(ball(0.085, 16), orange, 0, -0.085, 0, { scale: [1, 0.55, 1] }), mesh(toe, orange, 0, -0.1, -0.05, { rot: [0, Math.PI, 0], scale: 0.7 }));
    for (let i = -1; i <= 1; i++) f.add(mesh(toe, orange, i * 0.06, -0.1, 0.05, { rot: [0, i * 0.5, 0] }));
    f.position.set(s * 0.26, -0.03, 0.08); body.add(f);
  }

  // ---- satchel: the strap follows the shape of the body
  const strap = Array.from({ length: 40 }, (_, i) => { const a = (i / 40) * Math.PI * 2, y = 0.6 + 0.34 * Math.cos(a - 0.25), r = radiusAt(y) + 0.075; return V(Math.cos(a) * r, y, Math.sin(a) * r); });
  body.add(mesh(new T.TubeGeometry(new T.CatmullRomCurve3(strap, true), 90, 0.038, 8, true), leatherDark));
  const bag = group(mesh(box(0.46, 0.36, 0.18, 0.07), leather), mesh(box(0.48, 0.19, 0.21, 0.06), leatherDark, 0, 0.095, 0.01), mesh(ball(0.042, 12), GOLD(), 0, 0.015, 0.12), mesh(box(0.34, 0.24, 0.03, 0.01), toy("#fff3dc"), 0.03, 0.22, -0.03, { rot: [0, 0, 0.14] }));
  bag.position.set(-0.56, 0.22, 0.6); bag.rotation.set(-0.08, -0.72, 0.06); body.add(bag);

  // ---- the lantern hangs from a stick that the right wing holds
  const stick = new T.Group(); stick.position.set(0.93, 0.5, 0.36);
  stick.add(mesh(cyl(0.03, 0.036, 1.15, 10), toy("#6f3d2c"), 0.02, 0.22, 0, { rot: [0.16, 0, -0.1] }), mesh(new T.TorusGeometry(0.1, 0.025, 8, 20, Math.PI), toy("#6f3d2c"), 0.17, 0.78, 0.09));
  const flame = glowMat("#ffd268", 3.2), brass = GOLD(), lamp = new T.Group(); lamp.position.set(0.27, 0.78, 0.09);
  lamp.add(mesh(new T.TorusGeometry(0.07, 0.015, 8, 20), brass, 0, -0.07, 0, { cast: false }), mesh(new T.ConeGeometry(0.2, 0.15, 24), brass, 0, -0.19, 0, { cast: false }), mesh(ball(0.15, 20), flame, 0, -0.4, 0, { scale: [0.86, 1.15, 0.86], cast: false }), mesh(cyl(0.17, 0.2, 0.075, 24), brass, 0, -0.6, 0, { cast: false }));
  for (let i = 0; i < 6; i++) lamp.add(mesh(cyl(0.011, 0.011, 0.34, 6), brass, Math.cos(i * 1.047) * 0.165, -0.42, Math.sin(i * 1.047) * 0.165, { cast: false }));
  stick.add(lamp); body.add(stick);
  return { root, body, head, eyes, brows, wings, tail, lamp, flame, beakLow, stick };
}

/** Pose the bird for this moment: flap and puff go from 0 to 1, lid 1 is an open eye, joy opens the beak and wings. */
export function poseBird(bird, { time, flap, puff, look, lid, headTurn, joy = 0 }) {
  const idle = Math.sin(time * 2.1), beat = Math.sin(time * 24);
  bird.body.rotation.x = flap * 0.3 - puff * 0.08;
  bird.body.rotation.z = puff * Math.sin(time * 34) * 0.012 + joy * Math.sin(time * 9) * 0.07;
  bird.wings.forEach((w, i) => {
    const s = i ? 1 : -1, hold = i ? 1 - flap * 0.75 : 0;                                     // the right wing keeps the stick
    w.rotation.set(hold * -0.42, 0, s * (0.16 + 0.04 * idle + hold * 0.3 + puff * (i ? 0.1 : 0.6) + joy * (i ? 0.1 : 0.9 + 0.3 * beat) + flap * (1.35 + beat * (i ? 0.75 : 0.95))));
  });
  bird.head.rotation.set(-look.y * 0.2 - flap * 0.24 + idle * 0.012, headTurn, Math.sin(time * 0.7) * 0.05 + look.x * 0.06);
  bird.eyes.forEach((o) => o.scale.set(1 + puff * 0.1, Math.max(0.07, lid) * (1 + puff * 0.14), 1));
  bird.brows.forEach((o, i) => { const s = i ? 1 : -1; o.rotation.z = s * (0.12 - puff * 0.55 + joy * 0.25); o.position.y = o.userData.y + puff * 0.05 + joy * 0.06 + (lid < 0.5 ? -0.03 : 0); });
  bird.tail.rotation.x = idle * 0.06 - flap * 0.45; bird.tail.scale.x = 1 + flap * 0.35;
  bird.lamp.rotation.z = Math.sin(time * 1.7) * 0.1 + flap * Math.sin(time * 7) * 0.2; bird.lamp.rotation.x = flap * 0.35;
  bird.beakLow.rotation.x = Math.max(puff * 0.4, joy * (0.3 + 0.25 * Math.sin(time * 18)));
}
/** Thinner coat for slower computers. */
export const setCoat = (bird, n) => bird.root.traverse((o) => { if (o.isInstancedMesh) o.count = n; });
export const FULL_COAT = LAYERS;
