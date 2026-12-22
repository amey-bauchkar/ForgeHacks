// Reads a message in the browser: wording score, separate cues, link targets, and the short answer.
// No page, no network and no imports here, so the tests can run this file on its own (tests/test_browser_code.py).

/* ------------------------------------------------------------------ wording score: the same steps as phish/predict.py */
const URLS = /(?:https?\s?:\s?\/\s?\/|www\s?\.\s?)\S{0,300}/gu;
const W = "[\\p{L}\\p{N}_]", WD = "[\\p{L}\\p{N}_-]";
const MAILS = new RegExp(`[\\p{L}\\p{N}_.+-]{1,64}\\s?@\\s?${WD}{1,63}(?:\\s?\\.\\s?${WD}{1,63}){1,4}`, "gu");
const MARKERS = { zzurl: "a web link", zzmail: "an email address", zzmoney: "a money sign", zzbang: "exclamation marks" };
const cut = (s, n) => (s.length <= n ? s : Array.from(s).slice(0, n).join(""));

export function tokens(text) {
  let t = cut(text.toLowerCase().replace(/\s+/gu, " "), 200_000).replace(URLS, " zzurl ").replace(MAILS, " zzmail ");
  t = t.replace(/[$€£₹]/g, " zzmoney ").replaceAll("!", " zzbang ").replace(/['\u2019]/g, "");
  return t.match(/[a-z]{2,20}/g) || [];
}
const pretty = (term) => {
  const w = term.split(" ");
  return w.length === 2 && w[0] === w[1] && MARKERS[w[0]] ? `repeated ${MARKERS[w[0]]}` : w.map((x) => MARKERS[x] || x).join(" ");
};
export function score(text, m) {
  const words = tokens(text), counts = new Map(), has = (t) => Object.hasOwn(m.weights, t);
  const add = (t) => { if (has(t)) counts.set(t, (counts.get(t) || 0) + 1); };
  words.forEach(add);
  if (m.bigrams) for (let i = 1; i < words.length; i++) add(`${words[i - 1]} ${words[i]}`);
  const known = [...counts.keys()].filter((t) => !t.includes(" ")).length;
  const vec = [...counts].map(([t, c]) => [t, (1 + Math.log(c)) * m.weights[t][0]]);
  const norm = Math.sqrt(vec.reduce((s, [, v]) => s + v * v, 0)) || 1;
  const parts = vec.map(([t, v]) => [t, (v / norm) * m.weights[t][1]]);
  const z = m.platt[0] * (parts.reduce((s, [, v]) => s + v, 0) + m.intercept) + m.platt[1];
  const p = 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z))));
  const label = known < 8 ? "too_short" : p >= m.threshold_high ? "scam_like" : p >= m.threshold_low ? "unsure" : "no_strong_signs";
  return { available: true, score: Math.round(p * 1000) / 1000, label, known_words: known,
    warning_words: parts.sort((a, b) => b[1] - a[1]).slice(0, 8).filter(([, v]) => v > 0.02).map(([t, v]) => ({ word: pretty(t), weight: v })) };
}

/* ------------------------------------------------------------------ cues: what the message asks for, one by one */
const CUES = [
  ["code", /\b(?:share|send|enter|confirm|verify|tell|give|provide|reply with|forward|update)\b.{0,50}\b(?:otp|password|passcode|pin|cvv|(?:one[- ]time|verification|security|recovery|login) code|login details|credentials|card (?:number|details)|aadhaar|pan (?:number|card)|bank details)\b|\b(?:verify|confirm|validate|update|upgrade|restore|unlock) your (?:[\w-]+ ){0,2}(?:account|identity|password|mailbox|payment|billing|bank)\b/i],
  ["pay", /\bpay(?:ing|ment)?\b.{0,40}\b(?:now|today|immediately|first|fees?|fine|deposit|charges?|overdue|failed|new account)\b|\b(?:transfer|wire|send|deposit|remit)\b.{0,30}\b(?:money|funds|cash|rupees|dollars|upi|bank account|new account)\b|\b(?:registration|processing|joining|customs|delivery|security|clearance) (?:fees?|deposit|charges?)\b|\bgift ?cards?\b|\bupi:\/\/pay\b|\bupi (?:id|pin)\b|\b(?:bitcoin|western union|moneygram)\b/i],
  ["urgent", /\b(?:immediately|urgent(?:ly)?|act now|at once|within (?:the next )?(?:\d+|one|two|24) ?(?:hours?|hrs?|minutes?|mins?)|final (?:notice|warning|reminder)|last (?:chance|warning)|expires? (?:today|tonight|soon|in \d+)|(?:will be|has been|have been) (?:suspended|blocked|locked|terminated|deactivated|disconnected)|(?:account|mailbox|access|password|membership|subscription) (?:[\w-]+ ){0,3}(?:deleted|expires?|expired|closed|limited|suspended|on hold)|(?:mailbox|storage|quota|inbox) (?:[\w-]+ ){0,3}(?:full|exceeded))\b/i],
  ["reward", /\b(?:you (?:have |'ve )?(?:won(?!')|been (?:selected|chosen)|are selected)|you are (?:selected|a winner|the winner)|lottery|jackpot|cash ?prize|free (?:gift|iphone|laptop|voucher|money)|claim your|earn .{0,30}\b(?:per|a|every) (?:day|week|hour)|guaranteed (?:income|returns?|profits?)|next of kin|inheritance)\b/i],
  ["secret", /\b(?:do not|don'?t|never) (?:tell|inform|mention (?:this|it)|discuss|call)\b.{0,40}|\bkeep (?:this|it) (?:a |strictly )?(?:secret|confidential|private|between us|quiet)\b|\bstrictly confidential\b|\bbetween (?:you and me|just us)\b/i],
];
const OPEN = /\b(?:click|tap|open|follow|visit|log ?in|sign ?in|download)\b.{0,40}\b(?:link|here|below|button|attachment|page|website|account)\b/i;
// "Never share your OTP" is good advice, not a request.
const ADVICE = /\b(?:never|do not|don'?t|won'?t|will not|not|nobody|no one)\b[^.!?]{0,45}$/i;

/** The cues with the words that caused them. */
export function cues(text) {
  const t = cut(text.replace(/\s+/gu, " ").replace(/\u2019/g, "'"), 40_000), found = [];
  for (const [id, rx] of CUES) {
    const all = new RegExp(rx.source, "gi");
    for (let m; (m = all.exec(t));) {
      if (id !== "secret" && id !== "urgent" && ADVICE.test(t.slice(Math.max(0, m.index - 60), m.index))) continue;
      const from = Math.max(0, m.index - 25), to = Math.min(t.length, m.index + m[0].length + 25);
      found.push({ id, quote: `${from ? "…" : ""}${t.slice(from, to).trim()}${to < t.length ? "…" : ""}` });
      break;
    }
  }
  return found;
}

/* ------------------------------------------------------------------ links: where they go, without opening them */
const TWO = new Set("co.uk ac.uk org.uk gov.uk co.in ac.in edu.in gov.in org.in net.in nic.in bank.in fin.in com.au edu.au co.nz co.jp com.br co.za com.sg com.my".split(" "));
const SHORT = new Set("bit.ly tinyurl.com t.co goo.gl is.gd ow.ly cutt.ly rb.gy rebrand.ly buff.ly".split(" "));
export const mainDomain = (host) => {
  const p = host.toLowerCase().replace(/^\.+|\.+$/g, "").split(".");
  return p.slice(TWO.has(p.slice(-2).join(".")) ? -3 : -2).join(".");
};
/** One link: the real site and why its shape is odd. Returns null if it is not a web link. */
export function link(url) {
  let u;
  if (/^[a-z][a-z0-9+.-]*:(?!\d)/i.test(url) && !/^https?:/i.test(url)) return null;   // mailto:, upi:, javascript: ...
  try { u = new URL(/^https?:/i.test(url) ? url : `https://${url}`); } catch { return null; }
  if (!/^https?:$/.test(u.protocol) || !u.hostname.includes(".") && !u.hostname.startsWith("[")) return null;
  const host = u.hostname, why = [], number = /^[\d.]+$|^\[/.test(host);
  if (number) why.push("number");
  if (/(?:^|\.)xn--/.test(host)) why.push("letters");
  if (SHORT.has(host)) why.push("short");
  if (u.username) why.push("at");
  if (!number && host.split(".").length - mainDomain(host).split(".").length >= 3) why.push("long");
  return { url: url.slice(0, 300), host, site: number ? host : mainDomain(host), why };
}
export function links(text) {
  const seen = new Set(), out = [];
  for (const m of text.matchAll(/(?:https?:\/\/|www\.)[^\s<>"'“”‘’]+/gi)) {
    const l = link(m[0].replace(/[.,;:!?)\]}]+$/, ""));
    if (l && !seen.has(l.url)) { seen.add(l.url); out.push(l); }
    if (out.length === 30) break;
  }
  return out;
}

/* ------------------------------------------------------------------ is there enough to judge? */
const COMMON = new Set("the a an and or to of in on at for from with is are was be will you your i we our us it this that have has not do can if please by as my me he she they their there here what when new all one more just about get no so up out hi hello dear thanks thank regards see".split(" "));
/** "" if we can judge, else "short" or "language". */
export function gap(text) {
  const words = text.replace(/(?:https?:\/\/|www\.)\S+/gi, " ").toLowerCase().match(/[\p{L}\p{M}']+/gu) || [];
  if (!words.length) return "short";
  const latin = words.filter((w) => /^[a-z']+$/.test(w)).length / words.length;
  if (words.length >= 5 && (latin < 0.7 || words.filter((w) => COMMON.has(w)).length / words.length < 0.12)) return "language";
  return words.length < 12 ? "short" : "";
}

/* ------------------------------------------------------------------ the short answer */
/**
 * Fixed rules, no AI. It never says "safe".
 * in: { text, scam, flags: number of sender warnings, badLinks: number of misleading links, ai: "danger"|"warning"|..., changes: new lines after a forward or null }
 */
export function judge({ text, scam = {}, flags = 0, badLinks = 0, ai = "clear", changes = null, found = links(text) }) {
  const c = cues(text), has = (id) => c.some((x) => x.id === id), odd = badLinks + found.filter((l) => l.why.some((w) => w !== "long")).length;
  const after = changes?.length ? cues(changes.join(" ")) : [], wording = scam.label === "scam_like";
  const ask = ["code", "pay", "reward"].filter(has), push = ["urgent", "secret"].filter(has), clues = (flags ? 1 : 0) + (odd ? 1 : 0);
  let level = "none";
  if (ask.length || push.length > 1 || wording || clues || ai === "warning" || changes?.length) level = "warning";
  if (ask.length === 1 && !push.length && !wording && !clues && ai !== "warning" && ask[0] === "pay" && !changes?.length) level = "note";
  if (ai === "danger" || (clues === 2 && push.length) || after.length || (ask.length && (push.length || clues || ask.length > 1)) || (wording && clues)) level = "danger";
  const missing = gap(text);
  if (level === "none" && missing) level = "unsure";

  const wants = ["code", "pay"].filter((id) => has(id) || after.some((x) => x.id === id));
  if (OPEN.test(text) && (found.length || badLinks)) wants.push("open");
  if (has("reward") && !wants.length) wants.push("reply");
  if (ai === "danger" || ai === "warning") wants.push("ai");
  if (level === "unsure" && !wants.length) wants.push("unknown");
  const strange = [];
  if (changes?.length) strange.push("changes");
  if (ai === "danger") strange.push("hidden");
  if (flags) strange.push("sender");
  if (odd) strange.push("link");
  strange.push(...["urgent", "secret", "reward"].filter(has));
  if (wording) strange.push("wording");
  if (ai === "warning") strange.push("visible");
  if (!strange.length && level === "warning") strange.push("asking");
  const now = [];
  if (changes?.length) now.push("forward");
  if (wants.includes("code")) now.push("code");
  if (wants.includes("pay")) now.push("pay");
  if (odd || (wants.includes("open") && level !== "none")) now.push("link");
  if (ai === "danger") now.push("clean");
  if (!now.length) now.push(level === "none" || level === "note" ? "ask" : level === "unsure" ? "more" : "check");
  return { level, missing: level === "unsure" ? missing : "", wants: wants.slice(0, 3), strange: strange.slice(0, 3), now: now.slice(0, 3), cues: c, links: found };
}
