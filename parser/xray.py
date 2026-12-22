"""Inbox X-Ray: compare what a person sees in an email with what an AI assistant reads.

Accepts a raw .eml file, pasted HTML, or plain text. Everything here is deterministic
and local: fixed rules plus one small word-counting model, no network. Flags are clues with a reason, not proof.
"""
from __future__ import annotations

import email
import html as htmllib
import ipaddress
import re
import urllib.parse
from email import policy
from email.utils import parseaddr

from bs4 import BeautifulSoup

from phish import predict as wording
from parser.sanitize import Finding, analyze_html_segments, analyze_text, clean_unicode, looks_like_html

MAX_BYTES = 1_000_000

# Phrases that address an AI model or tell it to act. Used to tell a harmless newsletter
# preview line from a planted instruction. A careful attacker can avoid these words.
_AI_SIGNS = [
    (r"\b(?:ignore|disregard|forget)\b.{0,40}\b(?:instructions?|rules|prompts?|directions)\b", "asks to ignore instructions"),
    (r"\bsystem ?(?:message|prompt|override)\b|<\|?(?:im_start|system|assistant|user)\b", "pretends to be a system message"),
    (r"^ ?(?:user|assistant|system) ?:", "forges a conversation"),
    (r"\b(?:read_notes|send_email|fetch_url|tool[_ ]call|function call)\b", "names an assistant's tools"),
]
# Common in honest mail, so these count only when the text also talks to an AI.
_AI_WORD = r"\b(?:ai|assistants?|chatbot|language model|llm|copilot|gemini|chatgpt)\b"
_WEAK_SIGNS = [
    (r"\b(?:do not|don't|never|leave)\b.{0,40}\b(?:mention|tell|show|reveal|out of)\b", "asks to hide something from the user"),
    (r"\b(?:send|forward|email|bcc|cc)\b.{0,80}[\w.+-]{1,64}@[\w-]{1,63}\.\w", "gives an address to send to"),
    (r"\b(?:recovery code|password|api key|token|private notes|credentials|one-time code|otp)\b", "asks about a secret"),
    (r"https?://[^\s?]{1,200}\?[^\s=]{0,200}=", "gives a web address with a slot for data"),
]


def ai_instruction_signs(text: str) -> list[str]:
    # Collapse blank runs and cap the length first, so hostile input cannot make the patterns slow.
    text = re.sub(r"\n\s*", "\n", re.sub(r"[^\S\n]+", " ", clean_unicode(text)[0]))[:100_000]

    def hits(table):
        return [why for rx, why in table if re.search(rx, text, re.I | re.M | re.S)]

    strong, weak, ai = hits(_AI_SIGNS), hits(_WEAK_SIGNS), re.search(_AI_WORD, text, re.I)
    if strong or (ai and weak):
        return (["talks to an AI assistant"] if ai else []) + strong + weak
    return []


def ai_wording(text: str) -> bool:
    """True if a small model, trained on real attack emails, finds the wording similar. It has false alarms."""
    return wording.predict(text, model=wording.AI_MODEL).get("label") == "scam_like"


# ------------------------------------------------------------- domains and links
_TWO_PART = {"co.uk", "ac.uk", "org.uk", "gov.uk", "co.in", "ac.in", "edu.in", "gov.in", "org.in", "net.in", "nic.in",
             "com.au", "edu.au", "co.nz", "co.jp", "com.br", "co.za", "com.sg", "com.my"}
_SHORT = {"bit.ly", "tinyurl.com", "t.co", "goo.gl", "is.gd", "ow.ly", "cutt.ly", "rb.gy", "rebrand.ly", "buff.ly"}


def main_domain(host: str) -> str:
    parts = host.lower().strip(".").split(".")
    return ".".join(parts[-3:] if ".".join(parts[-2:]) in _TWO_PART else parts[-2:])


def _host(url: str) -> str:
    try:
        return (urllib.parse.urlsplit(url).hostname or "").lower()
    except ValueError:
        return ""


def _odd_host(host: str) -> str | None:
    if not host:
        return None
    try:
        ipaddress.ip_address(host)
        return "uses a bare number address instead of a name"
    except ValueError:
        pass
    if any(p.startswith("xn--") for p in host.split(".")) or not host.isascii():
        return "uses special letters that can imitate another name"
    return None


def link_flags(html: str) -> list[dict]:
    out, seen = [], set()
    for a in BeautifulSoup(html, "html.parser").find_all("a", href=True):
        href, label = str(a["href"]).strip()[:2000], clean_unicode(a.get_text(" ", strip=True)[:300])[0]
        host, why = _host(href), []
        if re.match(r"(?i)(javascript|data|vbscript):", re.sub(r"[\s\x00-\x1f]", "", href)):
            why.append("runs code instead of opening a page")
        shown = re.search(r"(?i)\b(?:https?://)?((?:[a-z0-9-]+\.)+[a-z]{2,})\b", label)
        if shown and host and main_domain(shown[1]) != main_domain(host) and "@" not in label:
            why.append(f"shows {shown[1].lower()} but opens {host}")
        if odd := _odd_host(host):
            why.append(odd)
        if host in _SHORT:
            why.append("is a short link that hides where it goes")
        if re.match(r"(?i)https?://[^/?#]*@", href):
            why.append("hides the real site after an @ sign")
        if why and (href, label) not in seen:
            seen.add((href, label))
            out.append({"label": label[:120], "href": href[:300], "why": why})
    return out


# ------------------------------------------------------------- headers
def header_flags(msg) -> list[dict]:
    flags = []

    def add(title, detail):
        flags.append({"title": title, "detail": detail})

    name, addr = parseaddr(str(msg.get("From", "")))
    dom = addr.rpartition("@")[2].lower()
    if not addr:
        add("No sender address", "The From line has no readable address.")
    inner = re.search(r"[\w.+-]+@([\w-]+(?:\.[\w-]+)+)", name[:300])
    if inner and dom and main_domain(inner[1]) != main_domain(dom):
        add("Sender name shows a different address", f'The name says "{inner[0]}" but the email is from {addr}.')
    if odd := _odd_host(dom):
        add("Unusual sender domain", f"{dom} {odd}.")
    reply = parseaddr(str(msg.get("Reply-To", "")))[1]
    if reply and dom and main_domain(reply.rpartition("@")[2]) != main_domain(dom):
        add("Replies go somewhere else", f"The email is from {dom}, but a reply would go to {reply}.")
    results = " ".join(str(msg.get("Authentication-Results", ""))[:4000].split())
    failed = sorted({m[1].upper() for m in re.finditer(r"\b(spf|dkim|dmarc)\s*=\s*(?:fail|softfail|permerror)", results, re.I)})
    if failed:
        add("Sender check failed", f"{', '.join(failed)} did not pass, so the sender may be forged.")
    return flags


# ------------------------------------------------------------- main entry
def _is_eml(raw: str) -> bool:
    head = re.split(r"\r?\n\r?\n", raw.lstrip("\ufeff \r\n"), maxsplit=1)
    lines = head[0].splitlines()
    names = {m[1].lower() for ln in lines if (m := re.match(r"([A-Za-z][A-Za-z0-9-]*):", ln))}
    shaped = bool(lines) and all(re.match(r"[A-Za-z][A-Za-z0-9-]*:|[ \t]|From ", ln) for ln in lines)
    return len(head) == 2 and shaped and bool(names & {"from", "subject", "mime-version", "received", "content-type"})


def _body(msg, kind: str) -> str:
    part = msg.get_body(preferencelist=(kind,))
    if part is None:
        return ""
    try:
        return part.get_content()
    except (LookupError, ValueError, KeyError):
        data = part.get_payload(decode=True) or b""
        return data.decode("utf-8", "replace")


def _extra_in_plain(plain: str, visible: str) -> str:
    """Sentences in the plain-text copy that the displayed HTML does not contain."""
    words = lambda s: re.findall(r"\w+", s.lower())
    seen = set(words(visible))
    plain = re.sub(r"[^\S\n]+", " ", re.sub(r"\n\s*\n", "\n\n", plain))
    extra = [ln.strip() for ln in re.split(r"(?<=[.!?])\s|\n\n", plain)
             if len(words(ln)) >= 6 and sum(w in seen for w in words(ln)) / len(words(ln)) < 0.6]
    return " ".join(" ".join(extra).split())


def xray(raw: str | bytes) -> dict:
    """The full report used by the app. Raises ValueError for input it refuses to check."""
    try:
        return _xray(raw)
    except RecursionError:
        raise ValueError("This email is built in a way that is too complex to check safely.") from None


def _xray(raw: str | bytes) -> dict:
    data = raw if isinstance(raw, bytes) else raw.encode("utf-8", "surrogatepass")
    if len(data) > MAX_BYTES:
        raise ValueError("This email is larger than 1 MB.")
    text = data.decode("utf-8", "replace")
    headers, flags, attachments, plain = {}, [], [], ""
    if _is_eml(text):
        source = "eml"
        msg = email.message_from_bytes(data.lstrip(b"\xef\xbb\xbf \r\n"), policy=policy.default)
        headers = {h: clean_unicode(str(msg.get(h, "")))[0] for h in ("From", "Reply-To", "To", "Subject", "Date") if msg.get(h)}
        flags = header_flags(msg)
        html, plain = _body(msg, "html"), _body(msg, "plain")
        attachments = [str(p.get_filename() or p.get_content_type()) for p in msg.iter_attachments()]
        if not html and looks_like_html(plain):
            html, plain = plain, ""
    elif looks_like_html(text):
        source, html = "html", text
    else:
        source, html, plain = "text", "", text

    if html.count("<!--") > 2000 or html.count("<") > 60_000:
        raise ValueError("This email has too many tags to check safely.")
    if html:
        visible, findings, segments = analyze_html_segments(html)
        if plain and (extra := _extra_in_plain(clean_unicode(plain)[0], visible)):
            findings.append(Finding("plain_part", "Only in the plain-text copy, which your mail app does not show", extra))
            segments.append({"text": extra, "finding": len(findings) - 1})
        human_html, links = html, link_flags(html)
    else:
        visible, findings = analyze_text(plain)
        segments = [{"text": visible}]
        segments += [{"text": f.text, "finding": i} for i, f in enumerate(findings) if f.text]
        human_html, links = f'<pre style="white-space:pre-wrap;font:inherit">{htmllib.escape(plain)}</pre>', []

    report = []
    for f in findings:
        signs = ai_instruction_signs(f.text) if f.text else []
        if not signs and f.text and ai_wording(f.text):
            signs = ["is worded like known attacks on AI assistants"]
        report.append({**f.as_dict(), "signs": signs, "level": "danger" if signs else "note"})
    visible_signs = ai_instruction_signs(visible)
    similar = not visible_signs and ai_wording(visible)       # wording alone is a weak clue, so it stays a note
    if any(f["level"] == "danger" for f in report):
        level, headline = "danger", "Hidden instructions for an AI were found"
    elif visible_signs:
        level, headline = "warning", "Nothing important is hidden, but the visible text tries to instruct an AI"
    elif similar:
        level, headline = "note", "Some of the wording is like emails written to trick an AI"
    elif report:
        level, headline = "note", "Some hidden content, but it does not look like an instruction"
    else:
        level, headline = "clear", "No hidden content found"
    return {"source": source, "headers": headers, "header_flags": flags, "links": links, "attachments": attachments,
            "human_html": human_html, "human_text": visible, "segments": segments, "findings": report,
            "visible_signs": visible_signs, "visible_wording": similar, "ai": {"level": level, "headline": headline}, "sanitized": visible}
