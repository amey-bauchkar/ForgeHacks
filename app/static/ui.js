// Shared helpers, moving between places, and the bridge to the 3D valley.
// All email and model text is untrusted: it is only ever added as text, never as HTML.
export const $ = (id) => document.getElementById(id);
export const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids.filter((k) => k !== null && k !== undefined));
  return n;
};
export const getJSON = async (url, opts) => {
  const r = await fetch(url, opts).catch(() => null), body = await r?.json().catch(() => null);
  if (!r?.ok || !body) throw new Error(typeof body?.detail === "string" ? body.detail : "The server did not answer. Check that it is running.");
  return body;
};
export const post = (url, body, type = "text/plain") => getJSON(url, { method: "POST", headers: { "Content-Type": type }, body });
export const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

let toastTimer;
export function toast(t) {
  $("toast").textContent = t;
  $("toast").classList.add("on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $("toast").classList.remove("on"), 2600);
}
export async function copy(text, done) {
  try { await navigator.clipboard.writeText(text); toast(done); }
  catch { toast("Your browser blocked copying. Select the text and copy it yourself."); }
}

export const KIND = {
  css_hidden: "Hidden by styling", tiny_text: "Too small to see", invisible_color: "Same colour as the background",
  html_comment: "HTML comment", non_visible_tag: "Part of the code, never shown", long_alt_text: "Long picture description",
  unicode_tags: "Invisible letters", variation_selectors: "Data hidden in invisible characters",
  zero_width: "Zero-width characters", bidi_control: "Text direction trick", base64_text: "Encoded text",
  plain_part: "Only in the plain-text copy", too_deep: "Buried under too many tags", attribute_text: "Inside the code of the page",
};
/** What the AI reads: normal text, with the hidden parts marked. */
export function film(segments, findings) {
  const mark = (f, text) => el("mark", { className: f.level === "danger" ? "" : "note" }, el("small", { textContent: KIND[f.kind] || f.kind }), text);
  const placed = new Set(segments.map((s) => s.finding));
  return [
    ...segments.map((s) => (s.finding === undefined ? document.createTextNode(s.text) : mark(findings[s.finding], s.text))),
    ...findings.filter((f, i) => f.text && !placed.has(i)).map((f) => mark(f, f.text)),
  ];
}
// Links are blocked by the page's policy anyway. This only stops a click from blanking the preview.
export const quietLinks = "<style>a,area,button,input,select,summary{pointer-events:none!important}</style>";
/** Attached pictures of this email, so that the preview can show them. */
export const withPictures = (html, pictures = []) => pictures.reduce((h, p) => (p.cid && /^[\w.@+-]+$/.test(p.cid) ? h.replaceAll(`cid:${p.cid}`, p.data) : h), html);

/* ------------------------------------------------------------------ places */
const PLACES = ["home", "spot", "xray", "message", "faces", "drill", "lab", "people"];
// Places without an own corner in the valley visit another one. They have no tab either.
const VISIT = { spot: "faces", message: "xray", people: "drill" };
let now = "home";
const enter = {};
export const active = () => now;
export const onEnter = (place, fn) => { enter[place] = fn; };
function show(first) {
  const want = location.hash.replace(/^#\/?/, "") || "home";
  now = PLACES.includes(want) ? want : "home";
  for (const p of PLACES) {
    $(p).hidden = p !== now;
    if ($(`tab-${p}`)) now === p ? $(`tab-${p}`).setAttribute("aria-current", "page") : $(`tab-${p}`).removeAttribute("aria-current");
  }
  document.body.dataset.place = now;
  endStory();
  valley?.place(VISIT[now] || now);
  if (!first) { scrollTo(0, 0); $(now).focus({ preventScroll: true }); }
  enter[now]?.();
}

/* ------------------------------------------------------------------ the valley and its short story */
let valley = null;
/** Tell the valley what happened, but only for the place on screen. It gets a word, never email text. */
export const tell = (place, action, value) => (now === place ? valley?.[action]?.(value) : undefined);

const STORY = ["Every email is a letter to you.", "But some letters hold words that only your AI can see.", "This canary carries a light."];
const seen = () => { try { return sessionStorage.getItem("story") === "seen"; } catch { return true; } };
function playStory() {
  document.body.classList.add("telling");
  $("story").hidden = false;
  valley.intro();
}
function caption(i) {
  $("caption").replaceChildren(...STORY[i].split(" ").flatMap((w, k) => {
    const s = el("span", { textContent: w });
    s.style.animationDelay = `${0.35 + k * 0.13}s`;
    return [s, " "];
  }));
  [...$("marks").children].forEach((m, k) => m.classList.toggle("on", k <= i));
}
function endStory() {
  if (!document.body.classList.contains("telling")) return;
  document.body.classList.remove("telling");
  $("story").hidden = true;
  try { sessionStorage.setItem("story", "seen"); } catch { /* private mode */ }
}
$("skip").onclick = () => valley?.skip();
$("replay").onclick = playStory;
addEventListener("keydown", (e) => {
  if (document.body.classList.contains("telling") && (e.key === "Escape" || e.key === "Enter")) { e.preventDefault(); valley?.skip(); }
});

async function openValley() {
  const flat = () => { document.body.classList.remove("waiting"); document.body.classList.add("flat"); };
  const slow = setTimeout(() => document.body.classList.remove("waiting"), 6000);
  try {
    const { start } = await import("/static/valley.js");
    valley = start($("valley"), { calm, onShot: caption, onIntroEnd: endStory });
    $("valley").classList.add("ready");
    if (!calm) $("replay").hidden = false;
    if (now !== "home") valley.place(VISIT[now] || now);
    else if (!calm && !seen()) playStory();
    enter[now]?.();
  } catch (e) { console.warn("The 3D valley did not start:", e.message); flat(); }   // the page works the same on a painted sky
  clearTimeout(slow);
  document.body.classList.remove("waiting");
}

export function open() {
  addEventListener("scroll", () => document.body.classList.toggle("scrolled", scrollY > 40), { passive: true });
  if ((location.hash === "" || location.hash === "#/") && !calm && !seen()) document.body.classList.add("waiting");
  addEventListener("hashchange", () => show(false));
  show(true);
  requestAnimationFrame(() => setTimeout(openValley, 30));
}
