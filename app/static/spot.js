// "Can you spot it?": one normal-looking email that changes when it is forwarded. The new text comes from the real check.
import { $, calm, getJSON, onEnter, post, quietLinks, tell, toast } from "/static/ui.js";

let data = null, step = 0;

async function load() {
  if (data) return;
  const raw = (await getJSON("/api/samples/forward-switch")).raw;
  const r = await post("/api/faces", raw), by = Object.fromEntries(r.views.map((v) => [v.id, v]));
  data = { now: by.now.html, forward: by.forward.html, line: by.forward.appears.join(" "), from: r.headers.From, subject: r.headers.Subject };
}
function show(n) {
  step = n;
  for (const [i, id] of ["spot-ask", "spot-send", "spot-end"].entries()) $(id).hidden = i !== n;
  $("spot-after").hidden = n < 2;
  $("spot-views").classList.toggle("two", n === 2);
  $("spot-title").textContent = ["Would you trust this email?", "Now you forward it", "It changed after you forwarded it"][n];
  tell("spot", "mood", n === 2 ? "danger" : "calm");
}
async function begin() {
  try { await load(); } catch (e) { toast(e.message); return; }
  $("spot-from").textContent = data.from;
  $("spot-subject").textContent = data.subject;
  $("spot-now").srcdoc = data.now + quietLinks;
  show(0);
}
for (const b of document.querySelectorAll("#spot-ask button")) b.onclick = () => {
  $("spot-said").textContent = { yes: "You trust it. It does look normal.", no: "You do not trust it. Good instinct, but what is wrong with it?", unsure: "You are not sure. That is a fair answer." }[b.value];
  show(1);
  $("spot-forward").focus({ preventScroll: true });
};
$("spot-forward").onclick = () => {
  $("spot-other").srcdoc = data.forward + quietLinks;
  $("spot-line").textContent = data.line;
  show(2);
  $("spot-title").focus({ preventScroll: true });
  $("spot-title").scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "nearest" });
};
$("spot-again").onclick = begin;
onEnter("spot", () => (data ? show(step) : begin()));
