// A small test with people: eight emails, one answer before and one after our short answer.
// Nothing is sent. The answers stay in this browser until the person saves or deletes them.
import { $, calm, el, getJSON, onEnter, post, quietLinks, toast } from "/static/ui.js";
import { judge, link } from "/static/read.js";
import { showCard } from "/static/card.js";

const KEY = "people-test", TOOL = "inbox-xray-people-test-1", CHOICE = { yes: "Trust it", no: "Do not trust it", unsure: "Not sure" };
let emails = [], state = null;

const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private mode: only kept until you leave */ } };
const right = (kind, answer) => answer === (kind === "bad" ? "no" : "yes");
const part = (id) => { for (const p of ["people-start", "people-email", "people-done"]) $(p).hidden = p !== id; };
function shuffle(xs) {
  const a = [...xs], r = crypto.getRandomValues(new Uint32Array(a.length));
  for (let i = a.length - 1; i > 0; i--) { const j = r[i] % (i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export const forJudge = (r) => ({ text: `${r.headers.Subject || ""}\n${r.human_text}`, scam: r.scam, flags: r.header_flags.length, badLinks: r.links.length, ai: r.ai.level, changes: r.after_forward,
  found: r.all_links.map((l) => ({ ...link(l.href), label: l.label })).filter((l) => l.host).map((l) => (r.links.some((b) => b.href === l.url && /shows/.test(b.why)) ? { ...l, why: ["other", ...l.why] } : l)) });

async function ask() {
  const i = state.answers.findIndex((a) => !a.after);
  if (i < 0) return done();
  const a = state.answers[i], mail = emails.find((e) => e.id === a.id), r = await post("/api/xray", mail.raw);
  part("people-email");
  $("people-count").textContent = `Email ${i + 1} of ${state.answers.length}`;
  $("people-from").textContent = r.headers.From;
  $("people-subject").textContent = r.headers.Subject;
  $("people-view").srcdoc = "<!doctype html><style>body{font:16px/1.5 'Segoe UI',Arial,sans-serif;margin:16px;color:#1f2937}</style>" + r.human_html + quietLinks;
  const second = Boolean(a.before);
  $("people-card").hidden = !second;
  if (second) { const j = judge(forJudge(r)); a.card = j.level; showCard($("people-card"), j, { plain: true }); }
  $("people-question").textContent = second ? "Now you have seen our short answer. Would you trust this email?" : "Would you trust this email?";
  $("people-buttons").replaceChildren(...Object.entries(CHOICE).map(([value, text]) => {
    const b = el("button", { className: "button", textContent: text, type: "button" });
    b.onclick = () => { a[second ? "after" : "before"] = value; save(); ask().then(() => (state.answers.every((x) => x.after) ? null : $("people-question").focus({ preventScroll: true }))).catch(fail); };
    return b;
  }));
  if (!second) scrollTo({ top: 0, behavior: "auto" });
  else $("people-card").scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "center" });
}
const fail = (e) => toast(e.message);

function count(list) {
  const n = list.length, k = (w) => list.filter((a) => right(a.kind, a[w])).length;
  return { n, before: k("before"), after: k("after"), helped: list.filter((a) => !right(a.kind, a.before) && right(a.kind, a.after)).length, misled: list.filter((a) => right(a.kind, a.before) && !right(a.kind, a.after)).length };
}
const withKind = (s) => s.answers.map((a) => ({ ...a, kind: emails.find((e) => e.id === a.id).kind }));

function done() {
  part("people-done");
  scrollTo(0, 0);
  const list = withKind(state), c = count(list);
  $("people-score").textContent = `Right answers: ${c.before} of ${c.n} before our short answer, ${c.after} of ${c.n} after it.`;
  $("people-list").replaceChildren(...list.map((a) => {
    const m = emails.find((e) => e.id === a.id);
    return el("li", {}, el("b", { textContent: `${m.raw.match(/^Subject: (.*)$/m)[1]}: ${a.kind === "bad" ? "a trick" : "normal"}` }), `${m.why.replace("OUR CARD MISSES THIS ONE.", "Our short answer misses this one. We put it in on purpose.")} You said: ${CHOICE[a.before].toLowerCase()}, then: ${CHOICE[a.after].toLowerCase()}.`);
  }));
}

$("people-agree").onchange = () => { $("people-go").disabled = !$("people-agree").checked; };
$("people-go").onclick = () => {
  state = { tool: TOOL, date: new Date().toISOString().slice(0, 10), answers: shuffle(emails.map((e) => ({ id: e.id }))) };
  save();
  ask().catch(fail);
};
$("people-save").onclick = () => {
  const a = el("a", { href: URL.createObjectURL(new Blob([JSON.stringify(state, null, 1)], { type: "application/json" })), download: `people-test-${Array.from(crypto.getRandomValues(new Uint8Array(3)), (x) => x.toString(16).padStart(2, "0")).join("")}.json` });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};
for (const id of ["people-delete", "people-stop"]) $(id).onclick = () => {
  state = null;
  try { localStorage.removeItem(KEY); } catch { /* nothing saved */ }
  $("people-agree").checked = false;
  $("people-go").disabled = true;
  part("people-start");
  toast("Your answers are deleted from this browser");
  scrollTo(0, 0);
};

/* ------------------------------------------------------------------ for the team: add up the saved files */
const valid = (s) => s?.tool === TOOL && Array.isArray(s.answers) && s.answers.length === emails.length && new Set(s.answers.map((a) => a?.id)).size === emails.length
  && s.answers.every((a) => emails.some((e) => e.id === a.id) && Object.hasOwn(CHOICE, a.before) && Object.hasOwn(CHOICE, a.after));
$("people-files").onchange = async () => {
  const good = [], bad = [], seen = new Set();
  for (const f of $("people-files").files) {
    try {
      const text = await f.text(), s = JSON.parse(text);
      if (!valid(s) || seen.has(text)) throw new Error();
      seen.add(text);
      good.push(s);
    } catch { bad.push(f.name); }
  }
  const all = good.flatMap(withKind), miss = emails.find((e) => e.why.includes("OUR CARD MISSES")).id;
  const row = (name, list) => { const c = count(list), p = (k) => (c.n ? `${k} of ${c.n} (${Math.round((100 * k) / c.n)}%)` : "none"); return el("tr", {}, el("th", { scope: "row", textContent: name }), ...[p(c.before), p(c.after), c.helped, c.misled].map((x) => el("td", { textContent: x }))); };
  $("people-table").replaceChildren(...(good.length ? [el("p", { textContent: `${good.length} ${good.length === 1 ? "person" : "people"}. This is a small test, not proof.` }),
    el("div", { className: "table-wrap", tabIndex: 0 }, el("table", {}, el("thead", {}, el("tr", {}, ...["Emails", "Right before", "Right after", "Changed to right", "Changed to wrong"].map((h) => el("th", { scope: "col", textContent: h })))),
      el("tbody", {}, row("All", all), row("Tricks", all.filter((a) => a.kind === "bad")), row("Normal emails", all.filter((a) => a.kind === "normal")), row("The trick that our card misses", all.filter((a) => a.id === miss)))))] : []),
  ...(bad.length ? [el("p", { className: "error", textContent: `Not used, because the test is not complete, not ours or a copy: ${bad.join(", ")}` })] : []));
  $("people-files").value = "";
};

let started = false;
onEnter("people", async () => {
  if (started) return;
  started = true;
  try {
    emails = await getJSON("/api/people");
    let old = null;
    try { old = JSON.parse(localStorage.getItem(KEY)); } catch { /* nothing saved */ }
    if (old?.tool === TOOL && old.answers?.length === emails.length && old.answers.every((a) => emails.some((e) => e.id === a?.id))) { state = old; await ask(); }
    else part("people-start");
  } catch (e) { started = false; fail(e); }
});
