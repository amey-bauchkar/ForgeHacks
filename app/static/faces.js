// One email, many faces: compare the email as seen now with four other situations.
import { $, active, el, film, onEnter, post, quietLinks, tell, toast, withPictures } from "/static/ui.js";

const FIRST = "forward-switch";
const TITLE = { forward: "After forwarding (simulated)", dark: "Dark mode", phone: "On a phone", ai: "What your AI reads" };
const buttons = [...document.querySelectorAll(".mirror")];
let report = null, loaded = null, own = null, request = 0, getSample = null;

/** The list of samples, and a way to load one. Called once at the start. */
export function setSamples(list, load) {
  getSample = load;
  $("faces-pick").replaceChildren(...list.map((s) => el("option", { value: s.id, textContent: `${s.subject}: ${s.about}` })));
  $("faces-pick").value = FIRST;
  if (active() === "faces") enter();
}
/** An email that the user brought along. It stays in this page's memory. */
export function setOwn(raw) {
  own = raw;
  if (!$("faces-pick").querySelector("[value=own]")) $("faces-pick").prepend(el("option", { value: "own", textContent: "Your own email" }));
  $("faces-pick").value = "own";
  loaded = null;
}

async function enter() {
  const want = $("faces-pick").value;
  if (!getSample) return;
  if (loaded === want) { mood(); return; }
  const mine = ++request;
  $("faces").setAttribute("aria-busy", "true");
  try {
    const r = await post("/api/faces", want === "own" ? own : await getSample(want));
    if (mine !== request) return;
    report = r;
    loaded = want;
    render();
  } catch (e) { toast(e.message); }
  if (mine === request) $("faces").setAttribute("aria-busy", "false");
}
$("faces-pick").onchange = enter;
onEnter("faces", enter);
const mood = () => report && tell("faces", "mood", { note: "calm" }[report.level] || report.level);

const count = (v) => {
  const n = v.appears.length + v.disappears.length;
  if (v.id === "ai") return n ? `${n} hidden part${n > 1 ? "s" : ""}` : "Nothing hidden";
  return n ? `${n} line${n > 1 ? "s" : ""} changed` : "Same words";
};

function render() {
  const by = Object.fromEntries(report.views.map((v) => [v.id, v]));
  $("faces-answer").textContent = report.headline;
  $("faces-answer").className = `answer ${{ note: "note-level" }[report.level] || report.level}`;
  for (const b of buttons) {
    const v = by[b.dataset.view], frame = b.querySelector("iframe");
    if (frame) frame.srcdoc = withPictures(v.html, report.pictures) + quietLinks;
    b.dataset.level = v.level;
    b.querySelector("i").textContent = count(v);
  }
  $("ai-mini").replaceChildren(...film(report.segments, report.findings));
  $("face-now").srcdoc = withPictures(by.now.html, report.pictures) + quietLinks;
  mood();
  const order = ["danger", "warning", "note"], best = order.map((l) => report.views.find((v) => v.level === l && v.id !== "ai")).find(Boolean);
  pick(best ? best.id : by.ai.level === "clear" ? "forward" : "ai");
}

function pick(id) {
  const v = report.views.find((x) => x.id === id), ai = id === "ai";
  buttons.forEach((b) => b.setAttribute("aria-pressed", b.dataset.view === id));
  $("other").dataset.view = id;
  $("other-title").textContent = TITLE[id];
  $("face-other").hidden = ai;
  $("face-ai").hidden = !ai;
  if (ai) $("face-ai").replaceChildren(...film(report.segments, report.findings));
  else $("face-other").srcdoc = withPictures(v.html, report.pictures) + quietLinks;
  const block = (title, lines, cls) => (lines.length ? [el("h3", { textContent: title }), el("ul", { className: `changes ${cls}` }, ...lines.map((t) => el("li", { textContent: t })))] : []);
  const kids = [...block(ai ? "Only your AI reads this" : "These words appear", v.appears, "in"), ...block("These words disappear", v.disappears, "out")];
  $("diff").replaceChildren(...(kids.length ? kids : [el("p", { textContent: ai ? "Your AI reads the same words as you." : "Nothing. This view shows the same words as now." })]));
  $("face-note").textContent = v.note;
  $("face-note").hidden = !v.note;
}
for (const b of buttons) b.onclick = () => report && pick(b.dataset.view);
