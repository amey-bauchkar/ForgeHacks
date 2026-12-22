// The short answer on top of a result: three lines, and the reasons behind one button. Built by fixed rules in read.js, no AI.
import { copy, el } from "/static/ui.js";
import { LANGS, WORDS, getLang, setLang } from "/static/words.js";

const cards = new Set();       // every card on the page, so that all of them change language together
const LOOK = { danger: "danger", warning: "warning", note: "warning", unsure: "none", none: "none" };   // never green: "nothing found" must not look like "safe"
const pick = (table, ids) => (ids.length ? ids : ["nothing"]).map((id) => table[id]);

/** The three lines as plain text, also used for the saved report. */
export function lines(j, t) {
  const all = (parts) => parts.map((p) => p + t.stop).join(" ");
  return [all(pick(t.wants, j.wants)), j.missing ? t.missing[j.missing] : all(pick(t.strange, j.strange)), j.now.map((n) => t.now[n]).join(" ")];
}

/** A link as text, with the real site in bold. It cannot be clicked. */
function linkLine(l, t) {
  const at = l.url.toLowerCase().indexOf(l.site), known = at >= 0;
  return el("li", {}, el("span", { className: "address" }, ...(known ? [l.url.slice(0, at), el("b", { textContent: l.url.slice(at, at + l.site.length) }), l.url.slice(at + l.site.length)] : [`${l.url} `, el("b", { textContent: l.site })])),
    l.label && l.label !== l.url ? el("span", { className: "small", textContent: `“${l.label}”` }) : null,
    l.why.length ? el("span", { className: "odd", textContent: l.why.map((w) => t.odd[w]).join(", ") }) : null);
}

/** The reasons: words, links, how to check, who to call. */
function reasons(j, t) {
  const part = (title, ...kids) => el("section", {}, el("h3", { textContent: title }), ...kids);
  return [
    part(t.cuesTitle, j.cues.length ? el("ul", { className: "plain" }, ...j.cues.map((c) => el("li", {}, el("b", { textContent: t.cue[c.id] }), el("q", { textContent: c.quote })))) : el("p", { textContent: t.noCues })),
    part(t.linksTitle, ...(j.links.length ? [el("p", { className: "small", textContent: t.linksNote }), el("ul", { className: "plain" }, ...j.links.map((l) => linkLine(l, t)))] : [el("p", { textContent: t.noLinks })])),
    part(t.verifyTitle, el("ul", {}, ...t.verify.map((x) => el("li", { textContent: x })))),
    part(t.helpTitle, el("p", { textContent: t.help })),
  ];
}

/**
 * Draw the card into `host`. options: { more: element with further details, plain: no buttons, about: lines for the saved report }
 */
export function showCard(host, j, { more = null, plain = false, about = [] } = {}) {
  const state = { open: false };
  const draw = () => {
    const l = plain ? "en" : getLang(), t = WORDS[l], [wants, strange, now] = lines(j, t);
    const row = (q, a) => [el("dt", { textContent: q }), el("dd", { textContent: a })];
    const kids = [el("h2", { className: `answer ${LOOK[j.level]}`, textContent: t.title[j.level] }),
      el("dl", {}, ...row(t.q[0], wants), ...row(t.q[1], strange), ...row(t.q[2], now))];
    if (!plain) {
      const why = el("button", { className: "button strong", textContent: state.open ? t.less : t.why, type: "button" });
      why.setAttribute("aria-expanded", state.open);
      why.onclick = () => { state.open = !state.open; draw(); host.querySelector("button").focus({ preventScroll: true }); };
      const reply = el("button", { className: "button", textContent: t.reply, type: "button" });
      reply.onclick = () => copy(t.safeReply, t.replied);
      const save = el("button", { className: "button", textContent: t.save, type: "button" });
      save.onclick = () => saveReport(j, about);
      const other = el("button", { className: "link-dark", textContent: t.other, type: "button", lang: l === "en" ? "hi" : "en" });
      other.onclick = () => { setLang(l === "en" ? "hi" : "en"); cards.forEach((d) => d()); host.querySelector(".link-dark").focus({ preventScroll: true }); };
      kids.push(el("p", { className: "row" }, why, reply, save, other));
      if (t.unchecked) kids.push(el("p", { className: "small", textContent: t.unchecked }));
      kids.push(el("div", { className: "reasons", hidden: !state.open }, ...reasons(j, t)));
      if (more) more.hidden = !state.open;
    }
    host.lang = l;
    host.replaceChildren(...kids);
    host.hidden = false;
  };
  if (host.redraw) cards.delete(host.redraw);
  if (!plain) { host.redraw = draw; cards.add(draw); }
  draw();
}

/** A plain text file, made in the browser. */
function saveReport(j, about) {
  const t = WORDS[getLang()], [wants, strange, now] = lines(j, t);
  const out = [t.report, "", ...about, "", t.title[j.level], "", `${t.q[0]} ${wants}`, `${t.q[1]} ${strange}`, `${t.q[2]} ${now}`, "",
    t.cuesTitle, ...(j.cues.length ? j.cues.map((c) => `- ${t.cue[c.id]}: "${c.quote}"`) : [t.noCues]), "",
    t.linksTitle, ...(j.links.length ? j.links.map((l) => `- ${l.url.replace(/^http/i, "hxxp").replace(l.host, l.host.replaceAll(".", "[.]"))}${l.why.length ? ` (${l.why.map((w) => t.odd[w]).join(", ")})` : ""}`) : [t.noLinks]), "",
    t.verifyTitle, ...t.verify.map((x) => `- ${x}`), "", t.helpTitle, t.help, ...(t.unchecked ? ["", t.unchecked] : [])];
  const a = el("a", { href: URL.createObjectURL(new Blob(["\ufeff", out.join("\r\n")], { type: "text/plain;charset=utf-8" })), download: "inbox-xray-report.txt" });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export { LANGS };
