/**
 * Builds every asset under `public/atelier/` from source media.
 *
 *   node scripts/build-media.mjs <shoots-dir> <renders-dir> [craft|worlds|stills|box|hero]
 *
 * Two kinds of source, never mixed:
 *  - `shoots`  the house's own camera originals (20-30 MP stills, garment
 *              footage). Craft details are straight crops of these. Nothing is
 *              retouched, generated or enlarged past the source resolution.
 *  - `renders` output of the Blender scripts in `scripts/film/`: sets, props and
 *              the opening film. No garment on sale is ever rendered.
 *
 * Output is plain WebP at the fixed widths in `ATELIER_WIDTHS`, which
 * `src/lib/cloudinary-loader.ts` picks between.
 */
import sharp from "sharp";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const [shoots, renders, only] = process.argv.slice(2);
if (!shoots || !renders) {
  console.error("usage: node scripts/build-media.mjs <shoots-dir> <renders-dir> [group]");
  process.exit(1);
}
const OUT = "public/atelier";
/** Keep in step with atelierUrl() in src/lib/cloudinary-loader.ts. */
const WIDTHS = [640, 1080, 1600];
const SCENE_WIDTHS = [...WIDTHS, 2400];

async function emit(input, name, { widths = WIDTHS, quality = 74 } = {}) {
  const file = path.join(OUT, name);
  mkdirSync(path.dirname(file), { recursive: true });
  const { width } = await sharp(input).metadata();
  for (const w of widths) {
    // A source narrower than the step is written at its own size. The loader can
    // then rely on every step existing, and nothing is ever upscaled.
    await sharp(input).resize(Math.min(w, width)).webp({ quality, effort: 5 }).toFile(`${file}-${w}.webp`);
  }
  console.log(name, `${width}px`);
}

/** [source, centre-x, centre-y, width] as fractions of the upright photograph. */
async function crop([src, cx, cy, w], aspect = 5 / 4) {
  const buf = await sharp(src).rotate().toBuffer();
  const m = await sharp(buf).metadata();
  const cw = Math.round(m.width * w);
  const ch = Math.min(m.height, Math.round(cw * aspect));
  const left = Math.max(0, Math.min(m.width - cw, Math.round(m.width * cx - cw / 2)));
  const top = Math.max(0, Math.min(m.height - ch, Math.round(m.height * cy - ch / 2)));
  return sharp(buf).extract({ left, top, width: cw, height: ch }).toBuffer();
}

const tmp = path.join(tmpdir(), `dstyle-media-${process.pid}`);
function frame(clip, seconds) {
  mkdirSync(tmp, { recursive: true });
  const f = path.join(tmp, `${clip}-${seconds}.png`);
  if (!existsSync(f))
    execFileSync("ffmpeg", ["-v", "error", "-y", "-ss", String(seconds), "-i", path.join(shoots, `${clip}.MOV`), "-frames:v", "1", f]);
  return f;
}
function heic(name) {
  mkdirSync(tmp, { recursive: true });
  const f = path.join(tmp, `${name}.jpg`);
  if (!existsSync(f)) execFileSync("sips", ["-s", "format", "jpeg", "-s", "formatOptions", "95", path.join(shoots, `${name}.HEIC`), "--out", f]);
  return f;
}

const S = (n) => path.join(shoots, n);
const P = (slug, n) => `public/products/${slug}/${n}.jpg`;
const TEAL = S("32A37D20-5606-441E-A005-250804C372C2.JPG");
const CORAL = S("B2778BD6-6F60-4A3F-A76D-ADB3AEDAB41C.JPG");

/** slug -> detail name -> crop. Names match `src/data/craft.ts`. */
const CRAFT = {
  "gold-zardozi-bridal-lehenga": {
    pleats: [S("_Q2A5919.JPG"), 0.2, 0.6, 0.4],
    bodice: [S("_Q2A5919.JPG"), 0.46, 0.76, 0.5],
    yoke: [S("_Q2A5889.JPG"), 0.43, 0.84, 0.4],
    tiers: [S("_Q2A5868.JPG"), 0.55, 0.62, 0.4],
    hem: [S("_Q2A5868.JPG"), 0.4, 0.87, 0.42],
  },
  "champagne-rose-embellished-set": {
    strap: [S("_Q2A6438.JPG"), 0.46, 0.47, 0.3],
    bustier: [S("_Q2A6438.JPG"), 0.58, 0.61, 0.42],
    belt: [S("_Q2A6438.JPG"), 0.54, 0.76, 0.34],
    brocade: [S("_Q2A6438.JPG"), 0.48, 0.86, 0.36],
    organza: [S("_Q2A6436.JPG"), 0.44, 0.78, 0.46],
  },
  "royal-blue-embellished-saree": {
    neckline: [S("_Q2A5997.JPG"), 0.47, 0.51, 0.4],
    sleeve: [S("_Q2A5997.JPG"), 0.62, 0.45, 0.24],
    buti: [S("_Q2A6119.JPG"), 0.6, 0.62, 0.3],
    border: [S("_Q2A6119.JPG"), 0.56, 0.78, 0.26],
    // Landscape, for the homepage light strip. Not a mark on the product page.
    sequins: [S("_Q2A5997.JPG"), 0.475, 0.555, 0.3, 1 / 2],
  },
  "sage-pearl-coord": {
    scallop: [S("_Q2A5767.JPG"), 0.5, 0.36, 0.52],
    beadwork: [S("_Q2A5767.JPG"), 0.46, 0.46, 0.32],
    waist: [S("_Q2A5767.JPG"), 0.58, 0.73, 0.48],
    flowers: [S("_Q2A5806.JPG"), 0.25, 0.7, 0.34],
  },
  "teal-mirror-drape": {
    collar: [TEAL, 0.54, 0.325, 0.22],
    sleeve: [TEAL, 0.45, 0.42, 0.24],
    waist: [TEAL, 0.56, 0.46, 0.24],
    leg: [TEAL, 0.56, 0.78, 0.36],
  },
  "coral-silk-drape-set": {
    panel: [CORAL, 0.54, 0.4, 0.2],
    cuff: [CORAL, 0.61, 0.52, 0.16],
    hem: [CORAL, 0.58, 0.75, 0.28],
    dupatta: [CORAL, 0.34, 0.77, 0.34],
  },
  "citrine-floral-anarkali-set": {
    neckline: [() => heic("4CFDE236-9921-462C-9C3D-2C8EFA9B0651"), 0.49, 0.35, 0.28],
    sleeve: [() => heic("4CFDE236-9921-462C-9C3D-2C8EFA9B0651"), 0.66, 0.4, 0.24],
    threadwork: [() => heic("4CFDE236-9921-462C-9C3D-2C8EFA9B0651"), 0.5, 0.57, 0.28],
    hem: [() => heic("4CFDE236-9921-462C-9C3D-2C8EFA9B0651"), 0.42, 0.72, 0.28],
  },
  "tassel-work-lehenga": {
    border: [P("tassel-work-lehenga", "02"), 0.64, 0.66, 0.5],
    sequins: [P("tassel-work-lehenga", "02"), 0.42, 0.74, 0.5],
  },
  "auspicious-hue-lehenga": {
    neck: [P("auspicious-hue-lehenga", "02"), 0.45, 0.28, 0.6],
    mirror: [P("auspicious-hue-lehenga", "02"), 0.45, 0.46, 0.62],
    waistband: [P("auspicious-hue-lehenga", "02"), 0.45, 0.82, 0.66],
  },
  "emerald-anarkali": {
    neckline: [P("emerald-anarkali", "01"), 0.54, 0.62, 0.5],
    cuff: [P("emerald-anarkali", "01"), 0.54, 0.79, 0.46],
  },
  "sand-organza-dupatta": {
    panel: [P("sand-organza-dupatta", "03"), 0.56, 0.6, 0.5],
    tassels: [P("sand-organza-dupatta", "03"), 0.5, 0.84, 0.5],
  },
  "emerald-mirrorwork-shirt-dress": {
    base: [() => frame("IMG_0235", 17.9), 0.5, 0.5, 1, 16 / 9],
    collar: [() => frame("IMG_0235", 11.6), 0.5, 0.66, 1],
    sleeve: [() => frame("IMG_0235", 26.4), 0.5, 0.45, 1],
    fringe: [() => frame("IMG_0235", 9.5), 0.5, 0.78, 1],
    side: [() => frame("IMG_0235", 16.2), 0.5, 0.55, 1],
  },
  "blush-sequin-floral-lehenga": {
    base: [() => frame("IMG_0865", 8.4), 0.5, 0.5, 1, 16 / 9],
    blouse: [() => frame("IMG_0865", 5.34), 0.5, 0.5, 1],
    sleeve: [() => frame("IMG_0865", 1.53), 0.5, 0.45, 1],
    skirt: [() => frame("IMG_0865", 2.29), 0.5, 0.5, 1],
    side: [() => frame("IMG_0865", 11.45), 0.5, 0.5, 1],
  },
  "peach-striped-embroidered-set": {
    base: [() => frame("IMG_0867", 11.0), 0.5, 0.5, 1, 16 / 9],
    corset: [() => frame("IMG_0867", 8.41), 0.5, 0.68, 1],
    frill: [() => frame("IMG_0867", 4.53), 0.5, 0.6, 1],
    lacing: [() => frame("IMG_0867", 9.71), 0.5, 0.64, 1],
    back: [() => frame("IMG_0867", 13.59), 0.5, 0.6, 1],
  },
  "ivory-sequin-cutout-set": {
    base: [() => frame("IMG_0871", 11.48), 0.5, 0.5, 1, 16 / 9],
    cutout: [() => frame("IMG_0871", 6.01), 0.5, 0.62, 1],
    sequins: [() => frame("IMG_0871", 1.64), 0.5, 0.42, 1],
    tie: [() => frame("IMG_0871", 2.73), 0.5, 0.45, 1],
    trouser: [() => frame("IMG_0871", 8.2), 0.5, 0.6, 1],
  },
};

const groups = {
  async craft() {
    for (const [slug, details] of Object.entries(CRAFT))
      for (const [name, [src, cx, cy, w, aspect]] of Object.entries(details)) {
        const file = typeof src === "function" ? src() : src;
        await emit(await crop([file, cx, cy, w], aspect), `craft/${slug}/${name}`, { quality: 72 });
      }
  },
  async worlds() {
    for (const w of ["bridal", "festive", "cocktail", "pret"])
      for (const a of ["L", "P"]) await emit(path.join(renders, `final/${w}-${a}.png`), `worlds/${w}-${a === "L" ? "wide" : "tall"}`, { widths: a === "L" ? SCENE_WIDTHS : WIDTHS });
  },
  async stills() {
    for (const s of ["sketch", "cut", "thread", "hoop", "table"]) await emit(path.join(renders, `still/${s}.png`), `making/${s}`);
  },
  async box() {
    // The open box: what shows before, and instead of, the clip.
    await emit(path.join(renders, "boxL/0071.png"), "film/dstyle-box-wide", { quality: 76 });
    await emit(path.join(renders, "boxP/0071.png"), "film/dstyle-box-tall", { quality: 76 });
  },
  async hero() {
    await emit(path.join(renders, "final/hero-L.png"), "hero/court-wide", { widths: SCENE_WIDTHS, quality: 78 });
    await emit(path.join(renders, "final/hero-P.png"), "hero/court-tall", { quality: 78 });
  },
};

for (const [name, run] of Object.entries(groups)) if (!only || only === name) await run();
rmSync(tmp, { recursive: true, force: true });
