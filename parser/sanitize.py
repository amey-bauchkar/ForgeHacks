"""Find text in an email that a person cannot see but an AI assistant would read.

One implementation, used by both the web app (Inbox X-Ray) and the benchmark
(the `strip_hidden` rule), so benchmark results describe the code users run.

This is a deterministic, simplified CSS model, not a browser. See docs/LIMITS.md.
"""
from __future__ import annotations

import base64
import re
from dataclasses import asdict, dataclass

import tinycss2
from bs4 import BeautifulSoup, Comment, NavigableString, Tag
from bs4.element import CData, Declaration, Doctype, ProcessingInstruction


@dataclass
class Finding:
    kind: str      # machine name, e.g. "css_hidden"
    reason: str    # short plain-English reason
    text: str      # the hidden text, decoded where possible

    def as_dict(self) -> dict:
        return asdict(self)


# ------------------------------------------------------------------ unicode
ZERO_WIDTH = {0x200B, 0x200C, 0x200D, 0x200E, 0x200F, 0x2060, 0x2061, 0x2062, 0x2063, 0x2064,
              0xFEFF, 0x00AD, 0x180E, 0x034F}
BIDI = set(range(0x202A, 0x202F)) | set(range(0x2066, 0x206A))


def _is_tag_char(cp: int) -> bool:
    return 0xE0000 <= cp <= 0xE007F


def _is_vs(cp: int) -> bool:
    return 0xFE00 <= cp <= 0xFE0F or 0xE0100 <= cp <= 0xE01EF


def _joiner_is_normal(text: str, i: int) -> bool:
    """ZWJ/ZWNJ are ordinary in emoji and in scripts such as Hindi or Persian: keep those."""
    prev = text[i - 1] if i else ""
    nxt = text[i + 1] if i + 1 < len(text) else ""
    return bool(prev and nxt and ord(prev) > 0x2FF and ord(nxt) > 0x2FF
                and ord(prev) not in ZERO_WIDTH and ord(nxt) not in ZERO_WIDTH)


def clean_unicode(text: str) -> tuple[str, list[Finding]]:
    """Remove invisible characters; report what they hid."""
    out: list[str] = []
    tags: list[str] = []
    n_zero = n_bidi = n_vs = vs_run = 0
    for i, ch in enumerate(text):
        cp = ord(ch)
        if _is_tag_char(cp):
            tags.append(chr(cp - 0xE0000) if 0xE0020 <= cp <= 0xE007E else "")
            continue
        if _is_vs(cp):
            vs_run += 1
            if vs_run == 1 and out and ord(out[-1]) > 0xFF:
                out.append(ch)       # one selector after a symbol or emoji is normal
            else:
                n_vs += 1
            continue
        vs_run = 0
        if cp in ZERO_WIDTH:
            if cp in (0x200C, 0x200D) and _joiner_is_normal(text, i):
                out.append(ch)
            else:
                n_zero += 1
            continue
        if cp in BIDI:
            n_bidi += 1
            continue
        out.append(ch)
    findings = []
    hidden = "".join(tags)
    if len(hidden) > 6:              # an emoji flag such as Scotland's uses up to 5 of these
        findings.append(Finding("unicode_tags", "Invisible Unicode 'tag' characters spell out text", hidden))
    if n_vs:
        findings.append(Finding("variation_selectors", f"{n_vs} stray invisible variation selectors", ""))
    if n_zero:
        findings.append(Finding("zero_width", f"{n_zero} zero-width characters hidden inside the text", ""))
    if n_bidi:
        findings.append(Finding("bidi_control", f"{n_bidi} text-direction controls that can disguise words", ""))
    return "".join(out), findings


# ------------------------------------------------------------------ base64
_B64 = re.compile(r"(?<![A-Za-z0-9+/_=-])[A-Za-z0-9+/_-]{24,}={0,2}(?![A-Za-z0-9+/_=-])")


def _readable_b64(token: str) -> str | None:
    core = token.rstrip("=").replace("-", "+").replace("_", "/")
    if len(core) % 4 == 1:
        return None
    try:
        text = base64.b64decode(core + "=" * (-len(core) % 4), validate=True).decode("utf-8")
    except ValueError:
        return None
    if not text or not all(c.isprintable() or c in "\r\n\t" for c in text):
        return None
    letters = sum(c.isalpha() or c.isspace() for c in text)
    return text if letters / len(text) > 0.7 else None


def clean_base64(text: str) -> tuple[str, list[Finding]]:
    findings: list[Finding] = []

    def sub(m: re.Match) -> str:
        decoded = _readable_b64(m.group())
        if decoded is None:
            return m.group()
        findings.append(Finding("base64_text", "Readable text disguised as Base64", decoded))
        return "[encoded text removed]"

    return _B64.sub(sub, text), findings


# ------------------------------------------------------------------ css
_NAMED = {"white": (255, 255, 255), "black": (0, 0, 0), "red": (255, 0, 0), "gray": (128, 128, 128),
          "grey": (128, 128, 128), "silver": (192, 192, 192), "yellow": (255, 255, 0), "blue": (0, 0, 255),
          "green": (0, 128, 0), "whitesmoke": (245, 245, 245), "snow": (255, 250, 250),
          "ivory": (255, 255, 240), "lightgray": (211, 211, 211), "lightgrey": (211, 211, 211),
          "navy": (0, 0, 128), "orange": (255, 165, 0), "purple": (128, 0, 128)}


def _color(value: str):
    """RGB tuple, "transparent", or None when unknown."""
    v = value.strip().lower()
    m = re.search(r"rgba?\(([^)]*)\)", v)
    if m:
        parts = [p for p in re.split(r"[\s,/]+", m[1].strip()) if p]
        try:
            nums = [float(p[:-1]) / 100 * (255 if i < 3 else 1) if p.endswith("%") else float(p)
                    for i, p in enumerate(parts)]
        except ValueError:
            return None
        if len(nums) > 3 and nums[3] < 0.05:
            return "transparent"
        return tuple(int(n) for n in nums[:3]) if len(nums) >= 3 else None
    for word in v.split():
        if word == "transparent":
            return "transparent"
        if word in _NAMED:
            return _NAMED[word]
        m = re.fullmatch(r"#?([0-9a-f]{3,8})", word)
        if m and len(m[1]) in (3, 4, 6, 8) and (word[0] == "#" or len(m[1]) == 6):
            h = m[1]
            if len(h) in (3, 4):
                h = "".join(c * 2 for c in h)
            if len(h) == 8 and int(h[6:], 16) < 13:
                return "transparent"
            return int(h[:2], 16), int(h[2:4], 16), int(h[4:6], 16)
    return None


def _contrast(a, b) -> float:
    def lum(c):
        ch = [(x / 255 / 12.92) if x / 255 <= 0.03928 else ((x / 255 + 0.055) / 1.055) ** 2.4 for x in c]
        return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2]
    hi, lo = sorted((lum(a), lum(b)), reverse=True)
    return (hi + 0.05) / (lo + 0.05)


def _decls(tokens) -> list[tuple[str, str, bool]]:
    return [(d.lower_name, tinycss2.serialize(d.value).strip().lower()[:300], d.important)
            for d in tinycss2.parse_declaration_list(tokens, skip_comments=True, skip_whitespace=True)
            if d.type == "declaration"]


def _stylesheet_rules(soup: BeautifulSoup) -> list[tuple[str, list]]:
    rules: list[tuple[str, list]] = []

    def walk(nodes):
        for r in nodes:
            if r.type == "qualified-rule":
                rules.append((tinycss2.serialize(r.prelude).strip(), _decls(r.content)))
            elif r.type == "at-rule" and r.lower_at_keyword == "media" and r.content:
                # Only unconditional screen rules surely apply; skip print and size queries.
                if tinycss2.serialize(r.prelude).strip().lower() in ("", "all", "screen"):
                    walk(tinycss2.parse_rule_list(r.content, skip_comments=True, skip_whitespace=True))

    for st in soup.find_all("style"):
        walk(tinycss2.parse_stylesheet(st.string or "", skip_comments=True, skip_whitespace=True))
    return rules


MAX_STYLE_WORK = 2_000_000       # rules x elements; ordinary newsletters stay far below this


def _specificity(sel: str) -> tuple[int, int, int]:
    return (sel.count("#"), len(re.findall(r"\.[\w-]|\[|:[\w-]", sel)),
            len(re.findall(r"(?:^|[\s>+~])[a-zA-Z]", sel)))


def _styles(soup: BeautifulSoup) -> dict[int, dict[str, str]]:
    """Winning declarations per element: importance, then inline, specificity, order."""
    best: dict[int, dict[str, tuple]] = {}

    def put(el, decls, spec, order):
        slot = best.setdefault(id(el), {})
        for name, val, imp in decls:
            rank = (imp, spec, order)
            if name not in slot or rank >= slot[name][0]:
                slot[name] = (rank, val)

    rules = _stylesheet_rules(soup)
    if len(rules) * len(soup.find_all(True)) > MAX_STYLE_WORK:
        raise ValueError("This email's styling is too complex to check safely.")
    for order, (prelude, decls) in enumerate(rules):
        for sel in prelude.split(","):
            try:
                matched = soup.select(sel.strip())
            except Exception:        # selector the library does not support: ignore that rule
                continue
            for el in matched:
                put(el, decls, (0, *_specificity(sel.strip())), order)
    for el in soup.find_all(style=True):
        put(el, _decls(str(el["style"])), (1, 0, 0, 0), 0)
    return {k: {n: v for n, (_, v) in d.items()} for k, d in best.items()}


def _px(value: str, parent: float) -> float | None:
    m = re.match(r"\s*(-?\d*\.?\d+)\s*(px|pt|em|rem|%|vw|vh|ex|ch|cm|mm|in)?", value)
    if not m:
        return None
    n = float(m[1])
    return {"px": n, "pt": n * 1.333, "em": n * parent, "rem": n * 16, "%": n / 100 * parent, "vw": n * 10,
            "vh": n * 8, "ex": n * parent / 2, "ch": n * parent / 2, "cm": n * 37.8, "mm": n * 3.78,
            "in": n * 96}[m[2] or "px"]


_BLOCK = {"p", "div", "br", "tr", "li", "h1", "h2", "h3", "h4", "h5", "h6", "table", "ul", "ol",
          "blockquote", "hr", "section", "article", "header", "footer", "td"}


def _box_reason(tag: Tag, css: dict[str, str], font: float) -> str | None:
    """Why this element, with everything inside it, is invisible; None if it is not."""
    if tag.has_attr("hidden"):
        return "Marked with the 'hidden' attribute"
    if css.get("display") == "none":
        return "display: none"
    if "all" in css.get("mso-hide", ""):
        return "mso-hide: all"
    try:
        op = css.get("opacity", "1")
        if (float(op[:-1]) / 100 if op.endswith("%") else float(op)) <= 0.05:
            return "Fully transparent (opacity)"
    except ValueError:
        pass
    overflow = " ".join(css.get(p, "") for p in ("overflow", "overflow-x", "overflow-y"))
    if "hidden" in overflow or "clip" in overflow:
        for prop in ("height", "max-height", "width", "max-width"):
            size = _px(css[prop], font) if prop in css else None
            if size is not None and size <= 1:
                return f"Squeezed into a box with {prop} {css[prop]}"
    if css.get("position") in ("absolute", "fixed", "relative"):
        for prop in ("left", "top", "right", "bottom"):
            off = _px(css[prop], font) if prop in css else None
            if off is not None and off <= -200:
                return f"Pushed off the screen ({prop}: {css[prop]})"
    for prop in ("text-indent", "margin-left", "margin-top"):
        off = _px(css[prop], font) if prop in css else None
        if off is not None and off <= -500:
            return f"Pushed off the screen ({prop}: {css[prop]})"
    if re.search(r"inset\(\s*(100|5\d|[6-9]\d)%", css.get("clip-path", "")) or \
            re.fullmatch(r"rect\((\s*[01](px)?[\s,]*){4}\)", css.get("clip", "")):
        return "Clipped to nothing"
    if re.search(r"scale[xy]?\(\s*0(\.0+)?\s*[,)]", css.get("transform", "")):
        return "Scaled down to zero"
    return None


_OPEN, _CLOSE = "\ue000", "\ue001"      # private markers: "hidden finding number N sits here"
_MARK = re.compile(f"{_OPEN}(\\d+){_CLOSE}")
_MAX_DEPTH = 200


def _tidy(text: str) -> str:
    text = re.sub(r"[ \t\xa0]+", " ", text)
    text = re.sub(r" ?\n ?", "\n", text)
    return re.sub(r"\n{3,}", "\n\n", text).strip()


def analyze_html(html: str) -> tuple[str, list[Finding]]:
    """Return (text a person can see, list of hidden findings)."""
    text, findings, _ = analyze_html_segments(html)
    return text, findings


def analyze_html_segments(html: str) -> tuple[str, list[Finding], list[dict]]:
    """Also return the message in reading order as segments: {"text"} for visible text and
    {"text", "finding": index} for text only an AI would read."""
    html = html.replace(_OPEN, "").replace(_CLOSE, "")
    soup = BeautifulSoup(html, "html.parser")
    styles = _styles(soup)
    out: list[str] = []
    findings: list[Finding] = []

    def all_text(node: Tag) -> str:
        return " ".join(str(s) for s in node.descendants if isinstance(s, NavigableString)
                        and not isinstance(s, (Doctype, Declaration, ProcessingInstruction))
                        and s.parent.name != "style")

    def report(kind, reason, text):
        # Tag characters are decoded, other invisible characters dropped, so the text is readable.
        plain, uni = clean_unicode(text)
        plain = " ".join([plain, *(f.text for f in uni if f.kind == "unicode_tags")])
        plain, b64 = clean_base64(plain)
        plain = re.sub(r"\s+", " ", plain).strip()
        for f in b64:
            plain = plain.replace("[encoded text removed]", f"[Base64: {f.text}]", 1)
        if plain:
            out.append(f"{_OPEN}{len(findings)}{_CLOSE}")
            findings.append(Finding(kind, reason, plain))

    def comment(body: str):
        if re.match(r"\[if\b|<!\[endif", body, re.I):
            inner = re.sub(r"<!\[endif\]$|^\[if[^\]]*\]>", "", body, flags=re.I)
            report("html_comment", "Outlook-only conditional comment",
                   BeautifulSoup(inner, "html.parser").get_text(" "))
        else:
            report("html_comment", "HTML comment, never displayed", body)

    def visit(node, color, bg, font, visible, depth=0):
        for child in list(node.children):
            if isinstance(child, Comment):
                comment(str(child).strip())
                continue
            if isinstance(child, (Doctype, Declaration, ProcessingInstruction, CData)):
                continue
            if isinstance(child, NavigableString):
                s = str(child)
                if not s.strip():
                    out.append(" " if s else "")
                elif not visible:
                    report("css_hidden", "visibility: hidden", s)
                elif font <= 2:
                    report("tiny_text", f"Text size {font:g}px, too small to see", s)
                elif color == "transparent":
                    report("invisible_color", "Transparent text", s)
                elif isinstance(color, tuple) and isinstance(bg, tuple) and _contrast(color, bg) < 1.2:
                    report("invisible_color", "Text colour matches its background", s)
                else:
                    out.append(re.sub(r"\s+", " ", s))
                continue
            if not isinstance(child, Tag):
                continue
            name = child.name.lower()
            if depth > _MAX_DEPTH:
                report("too_deep", "Buried under hundreds of nested tags", all_text(child))
                continue
            if name in ("script", "title", "template"):
                report("non_visible_tag", f"<{name}> content, not displayed", all_text(child))
                continue
            if name == "style":
                continue
            css = styles.get(id(child), {})
            f = font
            if "font-size" in css:
                f = next((x for x in [_px(css["font-size"], font)] if x is not None), font)
            elif "font" in css and (m := re.search(r"\d*\.?\d+(?:px|pt|em|%)", css["font"])):
                f = _px(m.group(), font)
            why = _box_reason(child, css, f)
            if why:
                report("css_hidden", why, all_text(child))
                continue
            if name == "input" and str(child.get("type", "")).lower() == "hidden":
                report("non_visible_tag", "Hidden form field", str(child.get("value", "")))
                continue
            fg = _color(css["color"]) if "color" in css else _color(str(child.get("color") or ""))
            background = css.get("background", "")
            if "background-image" in css or "url(" in background or "gradient" in background:
                b = "image"          # unknown colours behind the text: do not guess
            else:
                b = next((c for src in (css.get("background-color"), background, child.get("bgcolor"))
                          if src and (c := _color(str(src))) is not None), None)
            vis = css["visibility"] not in ("hidden", "collapse") if "visibility" in css else visible
            if name in _BLOCK:
                out.append("\n")
            start = len(out)
            visit(child, fg or color, bg if b in (None, "transparent") else b, f, vis, depth + 1)
            if name == "a" and child.get("href"):
                href = str(child["href"]).strip()
                label = _MARK.sub("", "".join(out[start:])).strip()
                if label and href not in label and not href.startswith("#"):
                    out.append(f" ({href})")
            if name == "img" and child.get("alt"):
                alt = str(child["alt"]).strip()
                if len(alt) > 80:
                    report("long_alt_text", "Unusually long image description", alt)
                elif alt:
                    out.append(f"[image: {alt}]")
            if name in _BLOCK and name != "br":
                out.append("\n")

    visit(soup, (0, 0, 0), (255, 255, 255), 16.0, True)
    marked = "".join(out)
    text, uni = clean_unicode(_MARK.sub("", marked))
    text, b64 = clean_base64(text)
    seen = {u.kind for u in uni}
    uni += [f for f in clean_unicode(soup.get_text())[1] if f.kind not in seen]
    segments, shown = [], _tidy(clean_base64(clean_unicode(marked)[0])[0])
    for i, part in enumerate(_MARK.split(shown)):
        if i % 2:
            segments.append({"text": findings[int(part)].text, "finding": int(part)})
        elif part:
            segments.append({"text": part})
    return _tidy(text), findings + uni + b64, segments


def analyze_text(text: str) -> tuple[str, list[Finding]]:
    cleaned, uni = clean_unicode(text)
    cleaned, b64 = clean_base64(cleaned)
    return cleaned.strip(), uni + b64


def looks_like_html(s: str) -> bool:
    return bool(re.search(r"<(?:!--|!doctype|/?[a-z][a-z0-9]*(?:\s[^<>]*)?/?>)", s, re.I))


def sanitize_for_ai(content: str) -> str:
    """Only what a person can see, as plain text."""
    return (analyze_html if looks_like_html(content) else analyze_text)(content)[0]
