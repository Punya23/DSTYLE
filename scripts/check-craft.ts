/**
 * Every close-up named in `src/data/craft.ts` has to exist at every width the
 * image loader can ask for, and every mark has to land on its photograph.
 *
 *   npx tsx scripts/check-craft.ts
 */
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { CRAFT, craftImage } from "../src/data/craft";
import loader from "../src/lib/cloudinary-loader";

const files = new Set<string>();
const want = (src: string) => {
  for (const width of [16, 640, 828, 1080, 1200, 1920, 3840]) files.add(loader({ src, width }));
};

for (const [slug, study] of Object.entries(CRAFT)) {
  assert(study.points.length >= 2, `${slug}: fewer than two points`);
  const ids = [...study.points, ...(study.extra ?? [])].map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length, `${slug}: duplicate id`);
  for (const p of study.points) assert(p.x > 0 && p.x < 100 && p.y > 0 && p.y < 100, `${slug}/${p.id}: mark is off the photograph`);
  for (const id of ids) want(craftImage(slug, id));
  if (study.base.startsWith("/atelier/")) want(study.base);
  else assert(existsSync(`public${study.base}`), `missing ${study.base}`);
}
for (const room of ["bridal", "festive", "cocktail", "pret"]) for (const shape of ["wide", "tall"]) want(`/atelier/worlds/${room}-${shape}`);
for (const shape of ["wide", "tall"]) {
  want(`/atelier/hero/court-${shape}`);
  want(`/atelier/film/dstyle-box-${shape}`);
  files.add(`/atelier/film/dstyle-box-${shape}.mp4`);
}
for (const cut of ["wide-1600", "wide-1280", "tall-720"]) files.add(`/atelier/film/first-thread-${cut}.mp4`);
want(craftImage("royal-blue-embellished-saree", "sequins"));
for (const still of ["sketch", "cut", "thread", "hoop", "table"]) want(`/atelier/making/${still}`);

const missing = [...files].filter((f) => !existsSync(`public${f}`));
assert.deepEqual(missing, [], "missing image files");
assert.equal(loader({ src: "/atelier/worlds/bridal-tall", width: 3840 }), "/atelier/worlds/bridal-tall-1600.webp");
assert.equal(loader({ src: "/atelier/worlds/bridal-wide", width: 1601 }), "/atelier/worlds/bridal-wide-2400.webp");
console.log(`craft ok: ${Object.keys(CRAFT).length} garments, ${files.size} files`);
