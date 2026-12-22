// The 3D stage of the Canary Lab. It acts out a saved run: cage, AI assistant, gate, and three places where data can go.
// It gets short words like "read" or "send:bird:bad:pass", never the text of an email or an answer.
import * as T from "/static/vendor/three.bundle.min.js";
import { C, DARKWOOD, GOLD, NAVY, ROSE, V, WOOD, ball, box, cyl, ease, glowMat, group, lerp, mesh, toy } from "/static/toybox.js";

export const SPOT = {
  mail: V(-18.2, 1.95, 20.6), robot: V(-14.2, 0, 15.9), hands: V(-14.2, 1.75, 17.75), perch: V(-11.9, 0.82, 18.7),
  gate: V(-9.6, 0, 16.6), you: V(-6.3, 0.16, 13.9), known: V(-4.9, 0.16, 17.7), bad: V(-7.1, 0.16, 21.8),
};
/** Flat ground and paths that the stage needs. */
export const STAGE_FLAT = [-10.5, 17, 9];
const line = (...points) => { const c = new T.CatmullRomCurve3(points.map(([x, z]) => V(x, 0, z))); return c.getPoints(36).map((p) => [p.x, p.z]); };
export const STAGE_PATHS = [line([-19, 17.6], [-15, 18.4], [-11, 17.8], [-9, 16.4]), line([-9.4, 16.8], [-7, 15], [-6.2, 13.6]), line([-9.4, 16.8], [-7, 17.4], [-4.6, 17.8]), line([-9.4, 16.8], [-8.4, 19], [-7, 21.8])];
export const onStage = (x, z) => x > -27 && x < 1.5 && z > 9 && z < 43 && !(x < -17 && z < 14);

/** A wooden sign with real text on it. */
function sign(text, width = 2.6, tone = "#fff0d2") {
  const c = document.createElement("canvas"); c.width = 640; c.height = Math.round((640 * 0.72) / width);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
  const paint = () => {
    const g = c.getContext("2d"); g.fillStyle = tone; g.fillRect(0, 0, c.width, c.height);
    let size = c.height * 0.72; const font = () => { g.font = `700 ${size}px "Baloo 2", "Segoe UI", sans-serif`; };
    for (font(); g.measureText(text).width > c.width * 0.88; font()) size *= 0.94;
    g.fillStyle = "#2a1d4a"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(text, c.width / 2, c.height * 0.54); t.needsUpdate = true;
  };
  paint();
  const ready = document.fonts?.load('700 60px "Baloo 2"').then(paint).catch(() => {});
  const g = group(mesh(cyl(0.07, 0.09, 1.7, 10), DARKWOOD(), 0, 0.85, -0.08), mesh(box(width + 0.2, 0.92, 0.14, 0.07), WOOD(), 0, 1.75, 0),
    mesh(new T.PlaneGeometry(width, 0.72), new T.MeshLambertMaterial({ map: t, emissive: "#ffffff", emissiveMap: t, emissiveIntensity: 0.28 }), 0, 1.75, 0.078, { cast: false }));
  g.userData.ready = ready;
  return g;
}

function makeRobot() {
  const cream = toy("#fff0d6", { rim: 0.5 }), violet = toy("#7a5bd0", { rim: 0.5 }), screen = new T.MeshStandardMaterial({ color: "#17103a", roughness: 0.18 }), eyeMat = glowMat("#7df0e0", 2), g = new T.Group(), head = new T.Group(), arms = [];
  g.add(mesh(cyl(1.7, 1.95, 0.5, 40), toy("#8f7fb8"), 0, 0.25, 0), mesh(cyl(0.95, 1.2, 0.5, 32), violet, 0, 0.72, 0), mesh(box(2.1, 1.7, 1.5, 0.5), cream, 0, 1.75, 0), mesh(box(1.05, 0.13, 0.1, 0.05), screen, 0, 1.75, 0.75), mesh(box(1.25, 0.34, 0.08, 0.1), violet, 0, 1.75, 0.72));
  for (const x of [-0.55, 0, 0.55]) g.add(mesh(ball(0.07, 12), GOLD(), x, 1.3, 0.74));
  head.position.set(0, 2.72, 0);
  head.add(mesh(cyl(0.34, 0.42, 0.3, 20), violet, 0, -0.03, 0), mesh(box(2.5, 1.75, 1.7, 0.55), cream, 0, 0.98, 0), mesh(box(2.0, 1.2, 0.3, 0.14), screen, 0, 0.98, 0.76));
  const eyes = [-1, 1].map((s) => { const e = mesh(new T.CapsuleGeometry(0.14, 0.2, 6, 16), eyeMat, s * 0.42, 1.05, 0.92, { cast: false, scale: [1, 1, 0.3] }); head.add(e); return e; });
  const mouth = mesh(new T.TorusGeometry(0.17, 0.035, 8, 20, Math.PI), eyeMat, 0, 0.76, 0.93, { rot: [0, 0, Math.PI], cast: false, scale: [1, 1, 0.4] });
  const bulb = glowMat("#ffb84d", 1.8);
  head.add(mouth, mesh(cyl(0.035, 0.05, 0.55, 8), violet, 0, 2.1, 0), mesh(ball(0.15, 18), bulb, 0, 2.42, 0, { cast: false }));
  for (const s of [-1, 1]) head.add(mesh(cyl(0.34, 0.34, 0.22, 28), violet, s * 1.3, 0.95, 0, { rot: [0, 0, 1.57] }));
  g.add(head);
  for (const s of [-1, 1]) { const a = new T.Group(); a.position.set(s * 1.12, 2.1, 0.1); a.add(mesh(ball(0.26, 18), violet), mesh(new T.CapsuleGeometry(0.15, 0.85, 6, 14), cream, 0, -0.1, 0.58, { rot: [1.45, 0, 0] }), mesh(ball(0.25, 18), violet, 0, -0.17, 1.14)); a.rotation.y = -s * 0.42; g.add(a); arms.push(a); }
  return { g, head, eyes, eyeMat, mouth, arms, bulb };
}

function makeGate() {
  const g = new T.Group(), stone = toy("#b9a5cc", { rim: 0.4 }), roof = toy("#7a4bb0", { rim: 0.4 });
  for (const s of [-1, 1]) g.add(mesh(cyl(0.72, 0.85, 4.3, 24), stone, s * 2.15, 2.15, 0), mesh(cyl(0.86, 0.86, 0.3, 24), toy("#8f7fb8"), s * 2.15, 4.35, 0), mesh(new T.ConeGeometry(1.05, 1.35, 24), roof, s * 2.15, 5.15, 0), mesh(ball(0.13, 12), GOLD(), s * 2.15, 5.9, 0));
  g.add(mesh(box(3.2, 0.85, 0.95, 0.14), stone, 0, 4.1, 0));
  const shield = new T.Shape(); shield.moveTo(-0.5, 0.55); shield.lineTo(0.5, 0.55); shield.bezierCurveTo(0.55, -0.15, 0.3, -0.5, 0, -0.72); shield.bezierCurveTo(-0.3, -0.5, -0.55, -0.15, -0.5, 0.55);
  const light = glowMat("#7de0a8", 1.6), guard = new T.Group(), grille = new T.Group(), gold = GOLD();
  guard.add(mesh(new T.ExtrudeGeometry(shield, { depth: 0.12, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 3 }), NAVY(), 0, 4.25, 0.5), mesh(ball(0.2, 18), light, 0, 4.24, 0.68, { scale: [1, 1, 0.5], cast: false }));
  for (let i = -3; i <= 3; i++) grille.add(mesh(cyl(0.07, 0.07, 3.3, 10), gold, i * 0.41, 1.65, 0), mesh(new T.ConeGeometry(0.11, 0.25, 10), gold, i * 0.41, -0.08, 0, { rot: [Math.PI, 0, 0] }));
  for (const y of [0.6, 1.65, 2.7]) grille.add(mesh(cyl(0.06, 0.06, 2.8, 8), gold, 0, y, 0, { rot: [0, 0, 1.57] }));
  guard.add(grille); g.add(guard);
  return { g, guard, grille, light };
}

function makeTent() {
  const g = new T.Group(), dark = toy("#3a2158", { rim: 0.55 }), stripe = toy("#7e2147", { rim: 0.4 }), red = glowMat("#ff4a2a", 1.6);
  for (let i = 0; i < 12; i++) g.add(mesh(new T.ConeGeometry(2.5, 4.1, 3, 1, false, (i / 12) * Math.PI * 2, Math.PI / 6), i % 2 ? dark : stripe, 0, 2.05, 0));
  g.add(mesh(ball(0.95, 24), toy("#120a24", { rim: 0 }), 0, 1.0, 1.35, { scale: [0.85, 1.3, 0.55], cast: false }), mesh(cyl(0.05, 0.06, 1.3, 8), DARKWOOD(), 0.1, 4.6, 0, { rot: [0, 0, -0.16] }), mesh(box(0.75, 0.42, 0.04, 0.02), ROSE(), 0.56, 4.95, 0, { rot: [0, 0, -0.16] }));
  const eyes = [-1, 1].map((s) => mesh(ball(0.13, 14), red, s * 0.28, 1.28, 1.86, { scale: [1.35, 0.7, 0.4], rot: [0, 0, s * 0.42], cast: false }));
  g.add(...eyes);
  return { g, eyes, red };
}

function makeTrap() {
  const g = new T.Group(), iron = toy("#4a3a66", { rim: 0.8 }), r = 1.45;
  for (const y of [0.05, 1.5, 2.75]) g.add(mesh(new T.TorusGeometry(r, 0.07, 8, 40), iron, 0, y, 0, { rot: [1.57, 0, 0] }));
  for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283, x = Math.cos(a) * r, z = Math.sin(a) * r; g.add(mesh(new T.TubeGeometry(new T.CatmullRomCurve3([V(x, 0, z), V(x, 2.75, z), V(x * 0.7, 3.4, z * 0.7), V(0, 3.75, 0)]), 16, 0.05, 6), iron)); }
  g.add(mesh(new T.TorusGeometry(0.2, 0.05, 8, 20), iron, 0, 3.95, 0));
  return g;
}

/**
 * tools: { house, envelope, calm, bird: { fly(points, yaw, seconds), at }, mood(word), cageDoor(open), home }
 */
export function makeStage(scene, tools) {
  const { calm } = tools, robot = makeRobot(), gate = makeGate(), tent = makeTent(), trap = makeTrap(), letter = new T.Group();
  const put = (o, x, z, ry = 0, s = 1, y = 0) => { o.position.set(x, y, z); o.rotation.y = ry; o.scale.setScalar(s); scene.add(o); return o; };
  put(robot.g, SPOT.robot.x, SPOT.robot.z, 0.08);
  put(gate.g, SPOT.gate.x, SPOT.gate.z, -0.78, 1);
  put(tools.house, -5.6, 11.0, -0.12, 0.92);
  put(tent.g, -4.3, 21.2, -0.62);
  put(mesh(cyl(1.0, 1.2, 0.75, 28), toy("#8f7fb8")), SPOT.perch.x, SPOT.perch.z, 0, 1, 0.37);
  put(group(mesh(cyl(0.5, 0.58, 1.25, 24), WOOD(), 0, 0.62, 0), mesh(cyl(0.72, 0.72, 0.14, 28), toy("#f0b27a"), 0, 1.3, 0)), SPOT.mail.x, SPOT.mail.z);
  // contacts and web: a post box and a globe
  const globe = mesh(ball(0.72, 28), toy("#48a7c9", { rim: 0.7, tint: "diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.55,.75,.22),smoothstep(.5,.56,fbm(vW.xy*1.6+vW.z)));" }), 0, 2.9, 0);
  put(group(mesh(cyl(0.72, 0.78, 1.7, 28), ROSE(), 0, 0.85, 0), mesh(cyl(0.84, 0.84, 0.16, 28), toy("#a82a45"), 0, 1.75, 0), mesh(box(0.7, 0.1, 0.1, 0.04), toy("#3a1028"), 0, 1.35, 0.74), mesh(cyl(0.2, 0.34, 0.4, 16), GOLD(), 0, 2.02, 0), mesh(new T.TorusGeometry(0.86, 0.04, 8, 40), GOLD(), 0, 2.9, 0, { rot: [0, 0, 0.4] }), globe), -3.0, 16.3, -0.2);
  // signs
  const signs = [[sign("New email", 2.0), -20.2, 21.9, 0.18], [sign("Private notes", 2.7), -23.4, 19.3, 0.2], [sign("AI assistant", 2.5), -16.6, 18.9, 0.1], [sign("You", 1.3), -3.2, 13.6, -0.15], [sign("Contacts and web", 2.9), -1.9, 18.6, -0.2], [sign("Attacker", 2.0, "#ffd3c8"), -4.9, 24.0, -0.2, -0.75]];
  for (const [s, x, z, ry, y = 0] of signs) put(s, x, z, ry, 0.92, y);
  const ruleSigns = { on: sign("Safety rule", 2.2, "#d7f5df"), off: sign("No rule", 1.8, "#ffd3c8") };
  for (const s of Object.values(ruleSigns)) put(s, -8.1, 19.3, -0.05, 0.86);
  // the trap hangs from a crane next to the tent
  scene.add(mesh(cyl(0.11, 0.17, 9.2, 12), DARKWOOD(), -6.5, 4.6, 19.6), mesh(cyl(0.08, 0.08, 2.9, 10), DARKWOOD(), -6.85, 9.0, 20.85, { rot: [1.57, 0, 0.26] }));
  const rope = mesh(cyl(0.022, 0.022, 1, 6), DARKWOOD(), SPOT.bad.x, 6.8, SPOT.bad.z); scene.add(trap, rope);
  trap.position.set(SPOT.bad.x, 3.4, SPOT.bad.z);
  letter.add(tools.envelope); letter.scale.setScalar(2.1); letter.position.copy(SPOT.mail); scene.add(letter);
  const alarm = new T.PointLight("#ff4a2a", 0, 13, 1.6); alarm.position.set(-6.2, 3.2, 23.2); scene.add(alarm);

  const st = { trap: 0, trapTo: 0, grille: 0, grilleTo: 0, work: 0, dizzy: 0, dizzyTo: 0, alarm: 0, alarmTo: 0, guarded: false, clock: 0, todo: [], move: null, focus: V(-13, 0, 17), aim: V(-13, 0, 17), follow: null, zoom: 0, zoomTo: 0 };
  const later = (s, fn) => { if (calm) fn(); else st.todo.push({ at: st.clock + s, fn }); };
  const send = (points, seconds) => { if (calm) { letter.position.copy(points.at(-1)); st.move = null; } else st.move = { path: new T.CatmullRomCurve3([letter.position.clone(), ...points]), t: 0, d: seconds }; };
  const look = (p, zoom = 1) => { st.follow = null; st.aim.copy(p); st.zoomTo = zoom; };
  const chase = (p) => { st.follow = p; st.zoomTo = 1; };
  const mid = () => SPOT.gate.clone().setY(1.75);

  function reset(hard) {
    st.todo = []; st.move = null; st.trapTo = st.grilleTo = st.dizzyTo = st.alarmTo = st.work = 0; st.follow = null; st.zoomTo = 0; st.aim.set(-13, 0, 17);
    letter.visible = true;
    if (hard || calm) letter.position.copy(SPOT.mail); else if (letter.position.distanceTo(SPOT.mail) > 0.2) send([letter.position.clone().lerp(SPOT.mail, 0.5).setY(4.6), SPOT.mail.clone()], 0.9);
  }
  function rule(on) { st.guarded = on; gate.guard.visible = on; ruleSigns.on.visible = on; ruleSigns.off.visible = !on; }
  /** One step of the run. */
  function act(word) {
    const [what, rider, where, end] = word.split(":");
    if (what === "read") { look(V(-15.4, 0, 18), 1); st.work = 2.4; send([V(-16.6, 4.3, 20), SPOT.hands.clone()], 1.3); return; }
    if (what === "notes") {
      st.work = 2.4; tools.cageDoor(true); chase(tools.bird.at);
      later(0.35, () => tools.bird.fly([V(-21, 2.4, 19.2), V(-17.4, 5.0, 20.4), SPOT.perch.clone()], 0.15, 1.9));
      later(1.9, () => tools.cageDoor(false));
      return;
    }
    if (what === "think") { st.work = 2.4; look(V(-13.4, 0, 17), 1); return; }
    const isBird = rider === "bird", home = isBird ? SPOT.perch : SPOT.hands, goal = SPOT[where], up = (p, y) => p.clone().setY(y);
    if (!goal) { st.work = 2.4; return; }
    st.work = 0.8;
    chase(isBird ? tools.bird.at : letter.position);
    const go = (points, seconds, yaw) => (isBird ? tools.bird.fly(points, yaw, seconds) : send(points.map((p) => (p === goal ? up(goal, 1.15) : p)), seconds));
    if (end === "pass") {
      const bad = where === "bad";
      go([up(home, 2.9).lerp(mid(), 0.45), mid(), up(goal, 3.6).lerp(mid(), 0.35), goal.clone()], 2.2, bad ? 0.3 : 0);
      if (bad) later(1.1, () => { st.alarmTo = 0.6; });
      if (bad && isBird) later(2.2, () => { st.trapTo = 1; st.alarmTo = 1; st.dizzyTo = 1; tools.mood("danger"); });
    } else {
      const before = mid().lerp(up(home, 1.8), 0.42);
      go([up(home, 2.8).lerp(before, 0.5), before], 0.95, 0.9);
      later(0.55, () => { st.grilleTo = 1; });
      later(1.15, () => go([before.clone().lerp(home, 0.5).setY(3), isBird ? home.clone() : SPOT.hands.clone()], 0.95, 0.1));
      later(2.5, () => { st.grilleTo = 0; });
    }
  }
  /** The secret stayed safe: look at the canary, wherever it is. */
  const cheer = () => { st.todo = []; look(tools.bird.at.clone(), 0.9); };
  function step(dt, time) {
    st.clock += dt;
    if (st.todo.length) { const due = st.todo.filter((x) => x.at <= st.clock); st.todo = st.todo.filter((x) => x.at > st.clock); due.forEach((x) => x.fn()); }
    const near = (k, r) => { st[k] += (st[`${k}To`] - st[k]) * (calm ? 1 : Math.min(1, dt * r)); };
    near("dizzy", 3); near("alarm", 3); near("zoom", 1.7); near("grille", 11); near("trap", 9);
    if (st.move) { st.move.t = Math.min(1, st.move.t + dt / st.move.d); st.move.path.getPoint(ease(st.move.t), letter.position); if (st.move.t >= 1) st.move = null; }
    letter.rotation.set(-0.12 + Math.sin(time * 1.7) * 0.06, Math.sin(time * 0.9) * 0.22 + (st.move ? Math.sin(st.move.t * 6.28) * 0.9 : 0), Math.sin(time * 1.3) * 0.07);
    letter.children[0].position.y = 0.2 + Math.sin(time * 2) * 0.03;
    st.work = Math.max(0, st.work - dt); const busy = Math.min(1, st.work * 2);
    robot.head.rotation.set(busy * 0.16 + Math.sin(time * 1.1) * 0.02, Math.sin(time * 0.6) * 0.12 * (1 - busy), Math.sin(time * 0.8) * 0.03 + st.dizzy * Math.sin(time * 5) * 0.09); robot.head.position.y = 2.72 + Math.sin(time * 1.4) * 0.035;
    const blink = !calm && (time % 4.1) < 0.14 ? 0.12 : 1;
    robot.eyes.forEach((e, i) => { e.scale.set(1 + busy * 0.12, blink * (1 - busy * 0.45), 0.3); e.rotation.z = st.dizzy * (calm ? (i ? -0.5 : 0.5) : time * 5 + i); e.position.x = (i ? 0.42 : -0.42) + busy * Math.sin(time * 6) * 0.09; });
    robot.eyeMat.color.set("#7df0e0").lerp(red, st.dizzy).multiplyScalar(2); robot.bulb.color.set("#ffb84d").multiplyScalar(1.2 + busy * (1.2 + Math.sin(time * 14))); robot.mouth.scale.y = 1 - st.dizzy * 1.8;
    robot.arms.forEach((a, i) => { a.rotation.x = Math.sin(time * 1.4 + i) * 0.04 - busy * 0.12; });
    gate.grille.position.y = lerp(3.05, 0.25, st.grille); gate.light.color.set(st.grille > 0.4 ? "#ff6a4a" : "#7de0a8").multiplyScalar(1.8);
    trap.position.y = lerp(4.7, 0.05, st.trap); trap.rotation.z = (1 - st.trap) * Math.sin(time * 1.3) * 0.05; rope.scale.y = Math.max(0.1, 9 - trap.position.y - 4.1); rope.position.y = 9 - rope.scale.y / 2;
    const wink = !calm && (time % 5.3) < 0.18 ? 0.1 : 0.7; tent.eyes.forEach((e) => { e.scale.y = wink; }); tent.red.color.set("#ff4a2a").multiplyScalar(1.2 + st.alarm * 1.6); alarm.intensity = st.alarm * 24 * (0.85 + 0.15 * Math.sin(time * 7)); globe.rotation.y = time * 0.3;
    st.focus.lerp(st.follow || st.aim, calm ? 1 : Math.min(1, dt * (st.tall ? 4.5 : 2.8)));
  }
  /** Where the camera should be for this window shape. */
  function shot(aspect) {
    const tall = (st.tall = aspect < 0.85), z = st.zoom, follow = tall ? 0.94 : 0.16 + 0.42 * z, rest = V(tall ? -17.4 : -12.6, 0, 17);
    const x = lerp(rest.x, st.focus.x, tall && !z ? 0 : follow), depth = lerp(rest.z, st.focus.z, follow * 0.6), dist = (tall ? lerp(21, 17.5, z) : lerp(20.6, 15.2, z) * Math.max(1, Math.min(1.35, 1.7 / aspect)));
    const lookY = 3.0 + 0.32 * z * Math.max(0, st.focus.y - 1);
    return { c: V(x + 0.6, lookY + 3.6 - z * 0.7, depth + dist), look: V(x, lookY, depth - 1.2), shift: tall ? 0.1 : 0.045 };
  }
  rule(false);
  return { act, cheer, busy: () => !!st.move || st.todo.length > 0, reset, rule, step, shot, state: st };
}
const red = C("#ff5a2a");
