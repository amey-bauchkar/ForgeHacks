// Picture check: shrink the email's own pictures in three simple ways, here in the browser. Nothing is loaded from the web.
import { $, el } from "/static/ui.js";
import { readCode } from "/static/message.js";
import { link } from "/static/read.js";

const WAYS = [["nearest", "Nearest"], ["bilinear", "Bilinear"], ["bicubic", "Bicubic"]];
const cubic = (t) => { t = Math.abs(t); return t <= 1 ? 1.5 * t ** 3 - 2.5 * t * t + 1 : t < 2 ? -0.5 * t ** 3 + 2.5 * t * t - 4 * t + 2 : 0; };

/** Source positions and weights for each output pixel along one side. */
function taps(from, to, way) {
  const out = [];
  for (let i = 0; i < to; i++) {
    const c = ((i + 0.5) * from) / to - 0.5, f = Math.floor(c), clip = (p) => Math.min(from - 1, Math.max(0, p));
    if (way === "nearest") out.push([[Math.min(from - 1, Math.floor(((i + 0.5) * from) / to)), 1]]);
    else if (way === "bilinear") out.push([[clip(f), 1 - (c - f)], [clip(f + 1), c - f]]);
    else out.push([-1, 0, 1, 2].map((k) => [clip(f + k), cubic(c - f - k)]));
  }
  return out;
}
export function shrink(src, w, h, W, H, way) {
  const xs = taps(w, W, way), ys = taps(h, H, way), out = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let r = 0, g = 0, b = 0;
    for (const [sy, wy] of ys[y]) for (const [sx, wx] of xs[x]) {
      const p = (sy * w + sx) * 4, k = wy * wx;
      r += src[p] * k; g += src[p + 1] * k; b += src[p + 2] * k;
    }
    const o = (y * W + x) * 4;
    out[o] = r; out[o + 1] = g; out[o + 2] = b; out[o + 3] = 255;
  }
  return out;
}

async function card(p) {
  const img = el("img", { alt: `Original picture: ${p.name}`, src: p.data });
  await img.decode();
  const w = img.naturalWidth, h = img.naturalHeight, c = el("canvas", { width: w, height: h }), g = c.getContext("2d", { willReadFrequently: true });
  g.fillStyle = "#fff";
  g.fillRect(0, 0, w, h);
  g.drawImage(img, 0, 0);
  const src = g.getImageData(0, 0, w, h).data;
  const parts = [2, 3, 4, 6, 8, 12, 16].filter((n) => Math.max(w, h) / n <= 900 && Math.min(w, h) / n >= 16);
  const size = el("select", {}, ...parts.map((n) => el("option", { value: n, textContent: `1/${n} of the size: ${Math.round(w / n)} × ${Math.round(h / n)} pixels` })));
  const small = WAYS.map(([, name]) => el("figure", {}, el("canvas"), el("figcaption", { textContent: name })));
  const draw = () => {
    const n = +size.value, W = Math.round(w / n), H = Math.round(h / n);
    WAYS.forEach(([way, name], i) => {
      const k = small[i].querySelector("canvas");
      k.width = W; k.height = H;
      k.setAttribute("role", "img");
      k.setAttribute("aria-label", `${p.name}, made smaller with ${name}`);
      k.getContext("2d").putImageData(new ImageData(shrink(src, w, h, W, H, way), W, H), 0, 0);
    });
  };
  const code = await readCode(p.data).catch(() => null), goes = code && link(code.trim());
  const box = el("div", { className: "picture" }, el("figure", { className: "big" }, img, el("figcaption", { textContent: `Original: ${p.name}, ${w} × ${h} pixels` }),
    code ? el("p", { className: "notice", textContent: goes ? `This picture holds a QR code. It opens ${goes.site}: ${code.slice(0, 300)}` : `This picture holds a QR code with this text: ${code.slice(0, 300)}` }) : null));
  if (!parts.length) { box.append(el("p", { textContent: "This picture is too small to shrink further." })); return box; }
  if (parts.includes(4)) size.value = 4;
  size.onchange = draw;
  draw();
  box.append(el("div", {}, el("label", {}, "Shrink to", size), el("div", { className: "small-ones" }, ...small)));
  return box;
}

let turn = 0;
export async function showPictures(list) {
  const mine = ++turn;
  $("pictures").hidden = !list.length;
  $("picture-list").replaceChildren();
  for (const p of list) {
    const c = await card(p).catch(() => el("p", { textContent: `${p.name} could not be opened as a picture.` }));
    if (mine !== turn) return;
    $("picture-list").append(c);
  }
}
