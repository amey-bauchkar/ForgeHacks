// Check any message: a text, a chat message or a QR code. All of it happens in this browser, nothing is sent.
import { $, calm, getJSON, onEnter, tell } from "/static/ui.js";
import { judge, link, links, score } from "/static/read.js";
import { showCard } from "/static/card.js";

let model = null, level = "calm", asked = 0;
/** The word list is loaded once. The message itself never leaves the page. */
export const wordList = () => (model ??= getJSON("/api/wording").catch((e) => { model = null; throw e; }));

/** Find QR codes in a picture. Returns the text or null. */
export async function readCode(source) {
  const { default: jsQR } = await import("/static/vendor/jsqr.min.js");
  const img = new Image();
  img.src = source;
  await img.decode();
  // Try a few sizes: phone photos are often too big, small pictures too small.
  for (const side of [900, 1600, 500]) {
    const k = Math.min(4, side / Math.max(img.naturalWidth, img.naturalHeight)), w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k));
    const c = Object.assign(document.createElement("canvas"), { width: w + 40, height: h + 40 }), g = c.getContext("2d", { willReadFrequently: true });
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 20, 20, w, h);
    const hit = jsQR(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
    if (hit?.data) return hit.data;
  }
  return null;
}

async function run() {
  const mine = ++asked, text = $("message-text").value;
  $("message-error").textContent = "";
  if (!text.trim()) throw new Error("Paste a message or choose a picture first.");
  if (text.length > 100_000) throw new Error("This message is too long. Paste the important part.");
  const m = await wordList();
  if (mine !== asked) return;
  const j = judge({ text, scam: score(text, m), found: links(text) });
  showCard($("message-card"), j, { about: ["Checked: a message, in the browser only"] });
  level = { none: "clear", note: "calm", unsure: "calm" }[j.level] || j.level;
  tell("message", "mood", level);
  $("message-card").scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "center" });
}
const empty = [...$("message-card").childNodes];
/** Never leave an old answer next to a new message. */
function clear() {
  asked++;
  $("message-code").hidden = true;
  $("message-card").lang = "en";
  $("message-card").replaceChildren(...empty);
  level = "calm";
}
const fail = (e) => { clear(); $("message-error").textContent = e.message; };
$("message-check").onclick = () => run().catch(fail);
$("message-text").oninput = () => { clear(); $("message-error").textContent = ""; };

const asData = (file) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(new Error("This file could not be read.")); r.readAsDataURL(file); });
export async function openPicture(file) {
  $("message-error").textContent = "";
  try {
    if (!/^image\/(png|jpeg|gif|webp|bmp)$/.test(file.type)) throw new Error("Choose a picture, for example PNG or JPEG.");
    if (file.size > 15_000_000) throw new Error("This picture is larger than 15 MB. Choose a smaller one.");
    const found = await readCode(await asData(file)).catch(() => { throw new Error("This picture could not be opened."); });
    if (!found) throw new Error("We found no QR code. Cut the picture so that the code is large and straight, and try again.");
    $("message-text").value = found;
    const l = link(found.trim());
    $("message-code").textContent = l && /^(https?:|www\.)/i.test(found.trim()) ? `The QR code opens this site: ${l.site}. We did not open it.` : /^upi:/i.test(found) ? "This QR code starts a UPI payment. You never need to scan a code or enter your PIN to receive money." : "The QR code holds this text:";
    $("message-code").hidden = false;
    await run();
  } catch (e) { fail(e); }
  $("message-file").value = "";
}
$("message-file").onchange = () => { if ($("message-file").files[0]) openPicture($("message-file").files[0]); };
addEventListener("paste", (e) => {
  const file = [...(e.clipboardData?.files || [])].find((f) => f.type.startsWith("image/"));
  if (file && !$("message").hidden) { e.preventDefault(); openPicture(file); }
});
$("message-example").onclick = () => {
  $("message-text").value = "Dear customer, your electricity will be disconnected tonight because your last bill was not updated. Pay now at http://power-bill.quick-pay.example/upi or your connection has been blocked. Do not call the office.";
  $("message-code").hidden = true;
  run().catch(fail);
};
onEnter("message", () => tell("message", "mood", level));
