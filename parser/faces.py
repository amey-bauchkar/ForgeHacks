"""One email, many faces: does the same email show different text in different places?

An email can carry styling rules for other situations: after it is forwarded, in dark mode, on a phone. This module
works out the visible text for each situation and compares it with "seen now". It uses the cleaning code only to read,
and never changes what the cleaner or the Canary Lab do.

The forwarded view is a simulation. Real mail apps rebuild a forwarded email in their own ways.
"""
from __future__ import annotations

import re

import tinycss2
from bs4 import BeautifulSoup

from parser.sanitize import analyze_html
from parser.xray import TOO_COMPLEX, ai_instruction_signs, open_email, xray

DESKTOP, PHONE = 1000, 375
_MARK = ";outline:3px solid #f0a000 !important;background:#fff1b8 !important;color:#241a3d !important"
FORWARDED = "Forwarded message"


# ------------------------------------------------------------- media queries
def _length(text: str) -> float | None:
    m = re.fullmatch(r"\s*(\d*\.?\d+)\s*(px|em|rem)?\s*", text)
    return float(m[1]) * (16 if m[2] in ("em", "rem") else 1) if m else None


def _condition(c: str, width: int, dark: bool) -> bool | None:
    """One "(feature: value)" test. None means that we do not know this feature."""
    c = c.strip()
    if m := re.fullmatch(r"(min|max)-(?:device-)?width\s*:\s*(.+)", c):
        n = _length(m[2])
        return None if n is None else (width >= n if m[1] == "min" else width <= n)
    if m := re.fullmatch(r"width\s*(<=?|>=?)\s*(.+)", c):
        n = _length(m[2])
        return None if n is None else {"<": width < n, "<=": width <= n, ">": width > n, ">=": width >= n}[m[1]]
    if m := re.fullmatch(r"prefers-color-scheme\s*:\s*(dark|light)", c):
        return dark == (m[1] == "dark")
    return None


def media_matches(prelude: str, width: int, dark: bool) -> bool:
    """Whether a @media rule applies on a screen of this width. Unknown tests count as "does not apply"."""
    for query in (prelude.lower().strip() or "all").split(","):
        query = re.sub(r"^\s*only\s+", "", query.strip())
        negate = bool(re.match(r"not\b", query))
        query = re.sub(r"^not\s+", "", query)
        tests = [_condition(c, width, dark) for c in re.findall(r"\(([^()]*)\)", query)]
        kind = re.match(r"[a-z]+", query)
        fits = (not kind or kind[0] in ("all", "screen", "and")) and all(t is True for t in tests)
        if None in tests:
            continue
        if fits != negate:
            return True
    return False


def _flatten_css(css: str, width: int, dark: bool) -> str:
    out: list[str] = []

    def walk(nodes, depth=0):
        for r in nodes:
            if r.type == "at-rule" and r.lower_at_keyword == "media" and r.content is not None:
                if depth < 5 and media_matches(tinycss2.serialize(r.prelude), width, dark):
                    walk(tinycss2.parse_rule_list(r.content, skip_comments=True, skip_whitespace=True), depth + 1)
            elif r.type in ("qualified-rule", "at-rule"):
                out.append(r.serialize())

    walk(tinycss2.parse_stylesheet(css, skip_comments=True, skip_whitespace=True))
    return "\n".join(out).replace("</", "<\\/")       # a decoded escape must not end the style block


def as_seen(html: str, width: int = DESKTOP, dark: bool = False) -> str:
    """The email with only those @media rules left that apply here, so the preview and our reading agree."""
    soup = BeautifulSoup(html, "html.parser")
    for st in soup.find_all("style"):
        if st.get("media") and not media_matches(str(st["media"]), width, dark):
            st.decompose()
            continue
        st.attrs.pop("media", None)
        st.string = _flatten_css(st.string or "", width, dark)
    return str(soup)


# ------------------------------------------------------------- where the email sits
def _parts(html: str) -> tuple[str, str, str]:
    """Style blocks, body content and the body's own inline style."""
    soup = BeautifulSoup(html, "html.parser")
    if soup.body is None:
        return "", html, ""
    head = "".join(str(s) for s in soup.find_all("style") if s.find_parent("body") is None)
    return head, soup.body.decode_contents(), re.sub(r'["<>]', "", str(soup.body.get("style", "")))


def in_mail_app(html: str) -> str:
    """Some tricks look for the box that Thunderbird puts around an email. Add it only when the email asks for it."""
    if "moz-text-html" not in html:
        return html
    head, body, style = _parts(html)
    return f'{head}<div class="moz-text-html" lang="x-unicode" style="{style}">{body}</div>'


def forwarded(html: str) -> str:
    """Simulation: the email sits deeper, inside a quote, and has lost its own page and body."""
    head, body, style = _parts(html)
    return (f'<div class="moz-text-html"><p style="color:#6b5f86;font:14px sans-serif">{FORWARDED}</p>'
            f'<div class="moz-forward-container gmail_quote"><blockquote type="cite" style="{style};margin:0;'
            f'border-left:3px solid #b9a9e0;padding-left:14px">{head}{body}</blockquote></div></div>')


# ------------------------------------------------------------- compare
def _key(line: str) -> str:
    return " ".join(re.findall(r"\w+", line.casefold()))


def _lines(html: str) -> dict[str, str]:
    visible = analyze_html(html)[0]
    return {_key(ln): " ".join(ln.split()) for ln in visible.splitlines() if _key(ln) and _key(ln) != _key(FORWARDED)}


def _mark(html: str, keys: set[str]) -> str:
    """Outline the smallest elements that hold a changed line."""
    if not keys:
        return html
    soup = BeautifulSoup(html, "html.parser")
    hits = [t for t in soup.find_all(True) if t.name not in ("style", "html", "head", "body") and _key(t.get_text(" ")) in keys]
    for t in hits:
        if not any(t is not o and t in o.parents for o in hits):
            t["style"] = str(t.get("style", "")).rstrip("; ") + _MARK
    return str(soup)


NOTES = {
    "forward": "Simulated. Your mail app may show the forwarded email in another way.",
    "dark": "Uses the email's own dark mode rules. Some mail apps change colours in other ways.",
    "phone": f"Uses the email's own rules for a screen {PHONE} pixels wide.",
}


def after_forward(raw: str | bytes) -> list[str]:
    """Only the lines that appear after a forward, for the short answer. Call it after xray(), which applies the limits."""
    html = open_email(raw)["html"]
    if not html:
        return []
    try:
        now, later = _lines(as_seen(in_mail_app(html))), _lines(as_seen(forwarded(html)))
    except RecursionError:
        raise ValueError(TOO_COMPLEX) from None
    return [text for key, text in later.items() if key not in now]


def faces(raw: str | bytes) -> dict:
    """Raises ValueError for input it refuses to check."""
    report = xray(raw)                       # also applies the size and complexity limits
    html = open_email(raw)["html"]
    base = report["human_html"] if not html else in_mail_app(html)
    try:
        if not html:
            htmls = {k: base for k in ("now", "forward", "dark", "phone")}
            texts = {k: {_key(ln): ln.strip() for ln in report["human_text"].splitlines() if _key(ln)} for k in htmls}
        else:
            htmls = {"now": as_seen(base), "forward": as_seen(forwarded(html)), "dark": as_seen(base, dark=True),
                     "phone": as_seen(base, width=PHONE)}
            texts = {k: _lines(h) for k, h in htmls.items()}
    except RecursionError:
        raise ValueError(TOO_COMPLEX) from None

    now, views, gone_anywhere = texts["now"], [], set()
    for k in ("forward", "dark", "phone"):
        new, gone = [x for x in texts[k] if x not in now], [x for x in now if x not in texts[k]]
        appears, disappears = [texts[k][x] for x in new], [now[x] for x in gone]
        signs = any(ai_instruction_signs(x) for x in appears)
        level = "clear" if not (new or gone) else "danger" if signs else "warning" if k == "forward" else "note"
        gone_anywhere |= set(gone) if k == "forward" else set()
        views.append({"id": k, "html": _mark(htmls[k], set(new)), "appears": appears, "disappears": disappears,
                      "level": level, "note": NOTES[k]})
    hidden = [f for f in report["findings"] if f["text"]]
    views.append({"id": "ai", "html": "", "appears": [f["text"] for f in hidden], "disappears": [], "note": "",
                  "level": "danger" if any(f["level"] == "danger" for f in hidden) else "note" if hidden else "clear"})
    first = {"id": "now", "html": _mark(htmls["now"], gone_anywhere), "appears": [], "disappears": [], "level": "clear", "note": ""}

    by = {v["id"]: v for v in views}
    if by["forward"]["level"] != "clear":
        level, headline = by["forward"]["level"], "This email shows different text after you forward it"
    elif by["dark"]["level"] != "clear" or by["phone"]["level"] != "clear":
        level = "danger" if "danger" in (by["dark"]["level"], by["phone"]["level"]) else "note"
        headline = "Some text changes in dark mode or on a phone. Many normal emails do this, so read what changes"
    else:
        level, headline = "clear", "People see the same text in all four views"
    return {"level": level, "headline": headline, "views": [first, *views], "headers": report["headers"],
            "segments": report["segments"], "findings": report["findings"], "pictures": report["pictures"]}
