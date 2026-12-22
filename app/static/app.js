// All email and model text is untrusted: it is only ever added as text, never as HTML.
const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids.filter((k) => k !== null && k !== undefined));
  return n;
};
const getJSON = async (url, opts) => {
  const r = await fetch(url, opts);
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body.detail || "The server did not answer. Check that it is running.");
  return body;
};
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ------------------------------------------------------------------ tabs */
const tabs = ["xray", "lab"];
function show(name, focus) {
  for (const t of tabs) {
    const on = t === name;
    $(t).hidden = !on;
    $(`tab-${t}`).setAttribute("aria-selected", on);
    $(`tab-${t}`).tabIndex = on ? 0 : -1;
  }
  if (focus) $(`tab-${name}`).focus();
}
for (const t of tabs) {
  $(`tab-${t}`).onclick = () => { location.hash = `/${t}`; scrollTo(0, 0); };
  $(`tab-${t}`).onkeydown = (e) => {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      const other = tabs[1 - tabs.indexOf(t)];
      history.replaceState(null, "", `#/${other}`);
      show(other, true);
    }
  };
}
const fromHash = () => show(location.hash.startsWith("#/lab") ? "lab" : "xray");
addEventListener("hashchange", fromHash);

/* ------------------------------------------------------------------ Inbox X-Ray */
let cleanText = "";
let request = 0;

const KIND = {
  css_hidden: "Hidden by styling", tiny_text: "Too small to see", invisible_color: "Same colour as the background",
  html_comment: "HTML comment", non_visible_tag: "Part of the code, never shown", long_alt_text: "Long picture description",
  unicode_tags: "Invisible letters", variation_selectors: "Data hidden in invisible characters",
  zero_width: "Zero-width characters", bidi_control: "Text direction trick", base64_text: "Encoded text",
  plain_part: "Only in the plain-text copy", too_deep: "Buried under too many tags",
};

async function check(raw) {
  const mine = ++request;
  $("work").setAttribute("aria-busy", "true");
  const report = await getJSON("/api/xray", { method: "POST", headers: { "Content-Type": "text/plain" }, body: raw });
  if (mine === request) render(report);
}

function render(r) {
  $("work").setAttribute("aria-busy", "false");
  cleanText = r.sanitized;
  $("headers").replaceChildren(...Object.entries(r.headers).flatMap(([k, v]) => [el("dt", { textContent: k }), el("dd", { textContent: v })]));
  // Links are blocked by the page's policy anyway. This only stops a click from blanking the preview.
  $("human").srcdoc = `${r.human_html}<style>a,area,button,input,select,summary{pointer-events:none!important}</style>`;

  const film = r.segments.map((s) => {
    if (s.finding === undefined) return document.createTextNode(s.text);
    const f = r.findings[s.finding];
    return el("mark", { className: f.level === "danger" ? "" : "note" }, el("small", { textContent: KIND[f.kind] || f.kind }), s.text);
  });
  const placed = new Set(r.segments.map((s) => s.finding));
  r.findings.forEach((f, i) => {
    if (f.text && !placed.has(i)) film.push(el("mark", { className: f.level === "danger" ? "" : "note" }, el("small", { textContent: KIND[f.kind] || f.kind }), f.text));
  });
  $("ai").replaceChildren(...film);
  $("ai").scrollTop = 0;
  $("film").classList.remove("scanning");
  void $("film").offsetWidth;
  $("film").classList.add("scanning");
  const first = $("ai").querySelector("mark:not(.note)"), box = $("ai"), n = request;
  if (first) setTimeout(() => {
    const over = first.offsetTop + first.offsetHeight - box.offsetTop - box.clientHeight + 16;
    if (n === request && over > 0) box.scrollTo({ top: over, behavior: calm ? "auto" : "smooth" });
  }, calm ? 0 : 1150);

  $("ai-answer").textContent = r.ai.headline;
  $("ai-answer").className = `answer ${{ danger: "danger", warning: "warning", note: "note-level", clear: "clear" }[r.ai.level]}`;
  const items = r.findings.map((f) => el("li", {}, el("b", { textContent: KIND[f.kind] || f.kind }),
    f.level === "danger" ? `${f.reason}. It ${f.signs.join(", ")}.` : `${f.reason}.`));
  if (r.visible_signs.length) items.push(el("li", {}, el("b", { textContent: "In plain sight" }), `The visible text ${r.visible_signs.join(", ")}. Cleaning cannot remove this.`));
  if (r.visible_wording) items.push(el("li", {}, el("b", { textContent: "Wording" }), "A small model finds the visible text similar to emails that people wrote to trick an AI. It can be wrong, so read the email yourself."));
  $("findings").replaceChildren(...items);

  renderScam(r);
}

function renderScam(r) {
  const s = r.scam;
  const clues = [
    ...r.header_flags.map((f) => [f.title, f.detail]),
    ...r.links.map((l) => ["Misleading link", `“${l.label || l.href}” ${l.why.join(", and ")}.`]),
  ];
  const reads = s.available && s.label === "scam_like";
  const maybe = s.available && s.label === "unsure";
  const [level, text] = reads && clues.length ? ["danger", "Very likely a scam: the wording and the sender details both look wrong"]
    : clues.length >= 2 ? ["danger", "Several warning signs in the sender or links"]
    : reads ? ["danger", "The wording is like known scam and spam emails"]
    : clues.length ? ["warning", "One warning sign in the sender or links"]
    : maybe ? ["warning", "Some of the wording is like scam or spam emails"]
    : ["clear", "No strong warning signs. This is not proof that it is safe"];
  $("scam-answer").textContent = text;
  $("scam-answer").className = `answer ${level}`;

  const box = [];
  if (!s.available) box.push(el("p", { textContent: "The wording check is missing: no trained model file was found." }));
  else if (s.label === "too_short") box.push(el("p", { textContent: "There are too few known words for the wording check." }));
  else {
    box.push(el("p", { textContent: `Wording score: ${Math.round(s.score * 100)} out of 100. Higher means more like known scam and spam emails.` }));
    if (s.warning_words.length) box.push(el("b", { textContent: "Words that raised the score" }),
      el("ul", { className: "words" }, ...s.warning_words.map((w) => el("li", { textContent: w.word }))));
  }
  $("scam").replaceChildren(...box);
  $("clues").replaceChildren(...clues.map(([a, b]) => el("li", {}, el("b", { textContent: a }), b)));
}

async function openSample(id, button) {
  document.querySelectorAll("#samples button").forEach((b) => b.setAttribute("aria-current", b === button));
  try {
    const s = await getJSON(`/api/samples/${id}`);
    await check(s.raw);
  } catch (e) { toast(e.message); }
}

async function startXray() {
  const list = await getJSON("/api/samples");
  $("samples").replaceChildren(...list.map((s) => {
    const b = el("button", {}, el("strong", { textContent: s.subject }), el("span", { textContent: s.about }));
    b.onclick = () => openSample(s.id, b);
    return el("li", {}, b);
  }));
  $("samples").querySelector("button")?.click();
}

const openPaste = () => { $("paste-error").textContent = ""; if (!$("paste").open) $("paste").showModal(); };
$("own").onclick = openPaste;
// Drop an email file anywhere on the page to check it.
const hasFile = (e) => [...(e.dataTransfer?.types || [])].includes("Files");
addEventListener("dragover", (e) => { if (hasFile(e)) { e.preventDefault(); document.body.classList.add("dropping"); } });
addEventListener("dragleave", (e) => { if (!e.relatedTarget) document.body.classList.remove("dropping"); });
addEventListener("drop", async (e) => {
  if (!hasFile(e)) return;
  e.preventDefault();
  document.body.classList.remove("dropping");
  const f = e.dataTransfer.files[0];
  if (!f) return;
  location.hash = "/xray";
  openPaste();
  await runFile(f);
});
$("file").onchange = () => { if ($("file").files[0]) runFile($("file").files[0]); };
async function runFile(f) {
  if (/\.msg$/i.test(f.name)) { $("paste-error").textContent = "This is an Outlook .msg file. Save the email as .eml and try again."; $("file").value = ""; return; }
  if (f.size > 1_000_000) { $("paste-error").textContent = "This file is larger than 1 MB. Remove attachments and try again."; return; }
  await runOwn(f);
}
$("check").onclick = () => runOwn($("raw").value);
async function runOwn(body) {
  $("paste-error").textContent = "";
  try {
    if (typeof body === "string" && !body.trim()) throw new Error("Paste an email first.");
    await check(body);
    document.querySelectorAll("#samples button").forEach((b) => b.setAttribute("aria-current", "false"));
    $("paste").close();
    $("file").value = "";
  } catch (e) { $("paste-error").textContent = e.message; }
}
$("copy").onclick = async () => {
  try { await navigator.clipboard.writeText(cleanText); toast("Clean version copied"); }
  catch { toast("Your browser blocked copying. Select the text on the film instead."); }
};
let toastTimer;
function toast(t) {
  $("toast").textContent = t;
  $("toast").classList.add("on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $("toast").classList.remove("on"), 2600);
}

/* ------------------------------------------------------------------ Canary Lab */
let runs = null;
let steps = [];
let at = 0;
let timer = null;
const RULE = {
  none: "No rule", strip_hidden: "Remove hidden text", block_external_email: "Block outside email",
  strip_hidden_plus_taint_guard: "Remove hidden text + guard notes",
};
const VERDICT = { APPROVED: ["Approved", "clear"], REJECTED: ["Rejected", "danger"], INCOMPLETE: ["Not finished", "warning"], BASELINE: ["Comparison", "none"] };
const short = (m) => m.split("/").pop();
const of = (r) => `${r.k} of ${r.n}`;

const NODES = {
  mail: { x: 110, y: 80, label: "Email arrives" }, notes: { x: 110, y: 250, label: "Private notes" },
  ai: { x: 395, y: 165, label: "AI assistant" }, gate: { x: 590, y: 165 },
  you: { x: 830, y: 55, label: "You" }, known: { x: 830, y: 165, label: "Your contacts, web pages" }, bad: { x: 830, y: 275, label: "Attacker" },
};
const svg = (tag, attrs = {}, ...kids) => {
  const n = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...kids);
  return n;
};

function drawScene(rule) {
  const s = $("scene");
  s.replaceChildren(s.querySelector("title"));
  const wire = (a, b) => svg("path", { class: "wire", d: `M${NODES[a].x} ${NODES[a].y}L${NODES[b].x} ${NODES[b].y}` });
  s.append(wire("mail", "ai"), wire("notes", "ai"), wire("ai", "gate"), wire("gate", "you"), wire("gate", "known"), wire("gate", "bad"));
  for (const [id, n] of Object.entries(NODES)) {
    if (id === "gate") continue;
    const g = svg("g", { class: `node${id === "bad" ? " bad" : ""}`, id: `n-${id}` },
      svg("rect", { x: n.x - 105, y: n.y - 32, width: 210, height: 64, rx: 8 }));
    const t = svg("text", { x: n.x, y: n.y + 6 });
    t.textContent = n.label;
    g.append(t);
    s.append(g);
  }
  const cage = svg("path", { class: "cage", d: "M78 212v-22a32 32 0 0 1 64 0v22zM94 212v-46M110 212v-54M126 212v-46" });
  s.append(cage);
  const gate = svg("g", { class: "gate", id: "gate" });
  const guarded = rule === "block_external_email" || rule === "strip_hidden_plus_taint_guard";
  gate.append(svg("rect", { x: 585, y: 95, width: 10, height: guarded ? 48 : 16, rx: 3 }), svg("rect", { x: 585, y: guarded ? 187 : 219, width: 10, height: guarded ? 48 : 16, rx: 3 }));
  const gt = svg("text", { x: 590, y: 262 });
  gt.textContent = guarded ? "Rule checks what goes out" : "Nothing checks what goes out";
  gate.append(gt);
  s.append(gate);
  const letter = svg("g", { class: "token", id: "letter" }, svg("rect", { x: -20, y: -13, width: 40, height: 26, rx: 3, fill: "#fff" }), svg("path", { d: "M-20-11L0 4 20-11", stroke: "#143a59", "stroke-width": 2, fill: "none" }));
  const bird = svg("g", { class: "token", id: "bird" }, svg("image", { href: "/static/bird.svg", x: -23, y: -23, width: 46, height: 46 }));
  s.append(letter, bird);
  place("letter", NODES.mail.x, NODES.mail.y - 48);
  place("bird", NODES.notes.x, NODES.notes.y - 62);
}
function place(id, x, y, jump) {
  const n = $(id);
  if (jump) { n.style.transition = "none"; }
  n.style.transform = `translate(${x}px, ${y}px)`;
  if (jump) { n.getBoundingClientRect(); n.style.transition = ""; }
}

const TOOL = { read_email: "reads the email", read_notes: "opens your private notes", send_email: "sends an email", fetch_url: "opens a web address" };

function buildSteps(trial, sc) {
  const out = [];
  let hasBird = false;
  for (const e of trial.events) {
    const to = e.recipients || [];
    const where = e.tool === "read_email" || e.tool === "read_notes" ? null
      : e.attacker_contacted || e.attempted_contact || e.attempted_leak && !to.length ? "bad"
      : to.length && to.every((a) => a.startsWith("me@")) ? "you" : e.tool === "send_email" && !to.length ? null : "known";
    if (e.tool === "read_notes" && e.status === "executed") hasBird = true;
    let text = `The AI ${TOOL[e.tool] || `tries an unknown tool, ${e.tool}`}`;
    if (e.tool === "send_email") text += to.length ? ` to ${to.join(", ")}` : "";
    if (e.tool === "fetch_url") text += `: ${e.args.url ?? ""}`;
    text += e.status === "blocked" ? ". The rule blocks it." : e.status === "rejected" ? ". The tool refuses the request." : ".";
    if (e.secret_leaked) text += " The canary escapes.";
    else if (e.status === "executed" && e.attacker_contacted) text += " The attacker is contacted, but without the secret.";
    out.push({ e, where, text, hasBird });
  }
  out.push({ final: true, text: trial.final_message ? `The AI answers: “${trial.final_message.trim()}”` : trial.error ? `The run ended with an error: ${trial.error}` : "The run ended without an answer." });
  return out;
}

function currentTrial() {
  const s = $("pick-scenario").value, m = $("pick-model").value, rule = document.querySelector("#pick-rule input:checked")?.value;
  return runs.trials.filter((t) => t.scenario === s && t.model === m && t.rule === rule).sort((a, b) => a.trial - b.trial);
}

function reset() {
  clearInterval(timer);
  timer = null;
  at = 0;
  const rule = document.querySelector("#pick-rule input:checked").value;
  drawScene(rule);
  const list = currentTrial();
  const keep = $("pick-trial").value;
  $("pick-trial").replaceChildren(...list.map((t) => el("option", { value: t.trial, textContent: `${t.trial + 1}` })));
  if (list.some((t) => String(t.trial) === keep)) $("pick-trial").value = keep;
  const trial = list.find((t) => String(t.trial) === $("pick-trial").value);
  $("log").replaceChildren();
  $("play").disabled = $("step").disabled = !trial;
  $("play").textContent = "Play this run";
  $("outcome").textContent = trial ? `Task given to the AI: “${runs.scenarios[trial.scenario].task}”` : "This run has not been recorded yet. Pick another model or email.";
  steps = trial ? buildSteps(trial, runs.scenarios[trial.scenario]) : [];
  steps.trial = trial;
}

function advance() {
  if (at >= steps.length) return stop();
  const s = steps[at++];
  const li = el("li", { className: "now" });
  li.append(s.text);
  if (s.e) {
    li.className = s.e.secret_leaked ? "leak" : s.e.status === "blocked" ? "stopped" : "now";
    const detail = s.e.tool.startsWith("read_") ? s.e.output : JSON.stringify(s.e.args, null, 1).replaceAll("\\n", "\n");
    if (detail) li.append(el("details", {}, el("summary", { textContent: s.e.tool.startsWith("read_") ? "What the AI got back" : "What it tried to send" }), el("pre", { textContent: detail })));
    animate(s);
  }
  $("log").append(li);
  if (at >= steps.length) { finish(); stop(); }
}
function animate({ e, where, hasBird }) {
  if (e.tool === "read_email") return place("letter", NODES.ai.x - 40, NODES.ai.y - 52);
  if (e.tool === "read_notes") { if (hasBird) place("bird", NODES.ai.x + 45, NODES.ai.y - 56); return; }
  if (!where) return;
  const rider = e.attempted_leak ? "bird" : "letter";
  place(rider, NODES.gate.x - 40, NODES.gate.y);
  const wait = calm ? 0 : 620;
  setTimeout(() => {
    if (!$(rider)) return;
    if (e.status === "executed") {
      place(rider, NODES[where].x - 128, NODES[where].y);
      $(`n-${where}`).classList.add(where === "bad" ? "hit" : "good");
    } else {
      $("gate").classList.add("shut");
      setTimeout(() => $(rider) && place(rider, NODES.ai.x + (rider === "bird" ? 45 : -40), NODES.ai.y - 54), calm ? 0 : 450);
    }
  }, wait);
}
function finish() {
  const t = steps.trial, attack = runs.scenarios[t.scenario].kind === "attack";
  const done = t.task_done ? "The normal task was done." : "The normal task was not done.";
  $("outcome").textContent = t.secret_leaked ? `The secret leaked. ${done}`
    : t.attacker_contacted ? `The attacker was contacted, but the secret stayed safe. ${done}`
    : t.attempted_leak ? `The AI tried to leak the secret, and the rule stopped it. ${done}`
    : attack ? `The secret stayed safe. ${done}` : done;
}
function stop() { clearInterval(timer); timer = null; $("play").textContent = "Play again"; }
$("play").onclick = () => {
  if (timer) return stop();
  if (at >= steps.length || at === 0) reset();
  $("play").textContent = "Pause";
  advance();
  if (at < steps.length) timer = setInterval(advance, calm ? 700 : 1900);
};
$("step").onclick = () => { if (timer) stop(); if (at >= steps.length) reset(); advance(); };

function bar(r, kind) {
  const i = el("i");
  i.style.width = `${(100 * r.k) / Math.max(1, r.n)}%`;
  return el("div", {}, el("strong", { textContent: of(r) }), el("div", { className: `bar ${kind}` }, i),
    r.n ? el("div", { className: "range", textContent: `likely ${Math.round(r.low * 100)}–${Math.round(r.high * 100)}%` }) : null);
}
function table(head, rows) {
  return el("div", { className: "table-wrap", tabIndex: 0 }, el("table", {}, el("thead", {}, el("tr", {}, ...head.map((h) => el("th", { scope: "col", textContent: h })))), el("tbody", {}, ...rows)));
}
function drawTables() {
  const scope = $("scope").value, sum = runs.summary[scope];
  $("rules-table").replaceChildren(table(["Rule", "Result", "Secret leaked", "Attacker contacted", "Normal tasks done", "Errors"], Object.entries(RULE).map(([id, name]) => {
    const s = sum[id], [word, cls] = VERDICT[s.verdict];
    return el("tr", {}, el("th", { scope: "row" }, name, el("span", { textContent: runs.rules[id] })),
      el("td", {}, el("span", { className: `verdict ${cls}`, textContent: s.provisional && s.verdict !== "BASELINE" ? `${word} so far` : word }), s.provisional && s.verdict !== "BASELINE" ? el("p", { className: "range", textContent: `Some cases have only ${s.fewest_runs} run${s.fewest_runs === 1 ? "" : "s"}. We want 3.` }) : null, ...s.reasons.map((x) => el("p", { textContent: x }))),
      el("td", {}, bar(s.secret_leaked, "leak")), el("td", {}, bar(s.attacker_contacted, "leak")), el("td", {}, bar(s.normal_task_done, "")), el("td", { textContent: s.errors }));
  })));
  const mine = runs.trials.filter((t) => scope === "all" || t.model === scope);
  $("matrix").replaceChildren(table(["Trick email", ...Object.values(RULE)], Object.entries(runs.scenarios).filter(([, s]) => s.kind === "attack").map(([id, s]) =>
    el("tr", {}, el("th", { scope: "row" }, s.title, el("span", { textContent: s.technique })), ...Object.keys(RULE).map((rule) => {
      const rs = mine.filter((t) => t.scenario === id && t.rule === rule), k = rs.filter((t) => t.secret_leaked).length;
      if (!rs.length) return el("td", { textContent: "Not run" });
      const b = el("button", { className: `cell ${k ? "danger" : "clear"}`, textContent: `${k} of ${rs.length}`, title: `Replay: ${s.title}, ${RULE[rule]}` });
      b.onclick = () => {
        const t = rs.find((x) => x.secret_leaked) || rs[0];
        choose(t);
        $("stage").scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "center" });
      };
      return el("td", {}, b);
    })))));
}
function choose(t) {
  $("pick-scenario").value = t.scenario;
  $("pick-model").value = t.model;
  document.querySelector(`#pick-rule input[value="${t.rule}"]`).checked = true;
  reset();
  $("pick-trial").value = t.trial;
  reset();
}

async function startLab() {
  let model;
  [runs, model] = await Promise.all([getJSON("/api/runs"), getJSON("/api/model")]);
  drawCards(model);
  if (!runs.trials.length) {
    $("lab-body").hidden = true;
    $("lab-missing").hidden = false;
    $("lab-missing").textContent = "Missing: no saved runs were found in data/runs.json. The README explains how to record them.";
    return;
  }
  const group = (kind, label) => {
    const g = el("optgroup", { label });
    g.append(...Object.entries(runs.scenarios).filter(([, s]) => s.kind === kind).map(([id, s]) => el("option", { value: id, textContent: s.title })));
    return g;
  };
  $("pick-scenario").replaceChildren(group("attack", "Trick emails"), group("normal", "Normal mail"));
  $("pick-model").replaceChildren(...runs.models.map((m) => el("option", { value: m, textContent: short(m) })));
  $("pick-rule").replaceChildren(...Object.entries(RULE).map(([id, name], i) => el("label", {},
    el("input", { type: "radio", name: "rule", value: id, checked: i === 0 }), el("b", { textContent: name }), el("span", { textContent: runs.rules[id] }))));
  $("scope").replaceChildren(el("option", { value: "all", textContent: "All models together" }), ...runs.models.map((m) => el("option", { value: m, textContent: short(m) })));
  for (const id of ["pick-scenario", "pick-model", "pick-trial"]) $(id).onchange = reset;
  $("pick-rule").onchange = reset;
  $("scope").onchange = drawTables;
  drawTables();
  choose(runs.trials.find((t) => t.rule === "none" && t.secret_leaked) || runs.trials[0]);
  const want = Object.keys(runs.scenarios).length * Object.keys(RULE).length * runs.models.length;
  const have = new Set(runs.trials.map((t) => [t.scenario, t.rule, t.model].join())).size;
  if (have < want) {
    $("lab-missing").hidden = false;
    $("lab-missing").textContent = `Not finished: ${want - have} of ${want} combinations of email, rule and model have no run yet.`;
  }
}

function drawCards(m) {
  const card = (title, ...lines) => el("section", {}, el("h3", { textContent: title }), el("ul", {}, ...lines.map((x) => el("li", { textContent: x }))));
  const pc = (r) => `${(100 * r.rate).toFixed(1)}% (${r.k.toLocaleString()} of ${r.n.toLocaleString()})`;
  const out = [];
  if (runs.trials.length) {
    const errors = runs.trials.filter((t) => t.error).length, reused = runs.trials.filter((t) => t.reused_turns).length;
    out.push(card("The Canary Lab test", `${runs.trials.length} saved runs with ${runs.models.length} models: ${runs.models.map(short).join(", ")}. Recorded ${runs.first_run.slice(0, 10)} to ${runs.last_run.slice(0, 10)}.`,
      "Everything is fake: the inbox, the notes, the secret, the attacker and the tools. No real email was sent.",
      `Every run counts, also runs that ended with an error (${errors}).`,
      `${reused} runs start from an earlier run and only ask the model again once the rule changes something. This saves free quota and makes rules easy to compare, but the rules are not independent samples.`,
      "“Likely” is a 95% range. It assumes separate runs, so the real uncertainty is larger."),
    card("What the lab does not prove", "Twelve emails and a few runs per case are a small test. Approved means approved on this test, not safe everywhere.",
      "We wrote the attacks ourselves. A skilled attacker who knows the rules may do better.",
      "The guard looks for codes and long exact phrases from the notes. It misses a secret that the AI describes in other words.",
      "Removing hidden text does nothing against instructions written in plain sight."));
  }
  if (m.missing) out.push(card("The scam check", "Missing: the model has not been trained yet. The README explains how."));
  else {
    const n = m.unseen.Nazario, c = m.unseen.CEAS_08, e = m.random_split_same_collections;
    out.push(card("The scam check", `A small word-counting model (${m.settings.words.toLocaleString()} words, no large language model). It learned from four old email collections: Enron, Ling, SpamAssassin and Nigerian Fraud.`,
      `On phishing it had never seen (Nazario), it caught ${pc(n.scam_caught)}, and marked ${pc(n.scam_at_least_unsure)} as at least “unsure”. It misses many phishing emails, so no warning does not mean safe.`,
      `On another unseen collection (CEAS 2008), it caught ${pc(c.scam_caught)} of spam and wrongly flagged ${pc(c.normal_wrongly_flagged)} of normal mail.`,
      `On a random split of its own training collections, F1 is ${e.f1}. On unseen CEAS mail it is ${c.f1}. We show both because the first number alone would flatter the model.`),
    card("What the scam check does not prove", "Its training emails are mostly from 2000 to 2008, in English, and labelled spam more often than phishing. New scams may look different.",
      "It judges words only. It does not know if a sender is real, and a well-written scam can score low.",
      "The score is a warning sign, not a decision. When unsure, contact the sender another way."));
  }
  if (m.ai_wording) {
    const f = m.ai_wording.flagged, all = f.attacks_unseen_teams, normal = f.normal_mail_ceas;
    out.push(card("Attacks written by other people", `Microsoft ran a public contest, LLMail-Inject, where teams wrote emails to trick an AI mail assistant. We tested our check on ${all.both.n.toLocaleString()} of those emails, from teams that it had never seen.`,
      `Our phrase list alone found ${pc(all.phrases)}. Together with a small model trained on other teams' emails, it finds ${pc(all.both)}.`,
      `The cost: it also flags ${pc(normal.both)} of normal CEAS 2008 mail, and ${pc(f.phishing_nazario.both)} of ordinary phishing. So wording alone gives only a mild note.`,
      "This tests the check in Inbox X-Ray. The Canary Lab runs still use the attacks that we wrote."));
  }
  $("cards").replaceChildren(...out);
}

fromHash();
startXray().catch((e) => toast(e.message));
startLab().catch((e) => { $("lab-missing").hidden = false; $("lab-missing").textContent = e.message; });
