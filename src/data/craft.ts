/**
 * "Explore the Craft": close-ups of the actual garments, with the point on the
 * full-length photograph each one was taken from.
 *
 * Rules for editing this file:
 *  - Every `detail` is a crop of the house's own photograph or footage of that
 *    exact piece (see `scripts/build-media.mjs`). Nothing here is rendered.
 *  - `note` says only what the photograph shows, or repeats the material already
 *    recorded on the product. Techniques, hours and origins that nobody has
 *    confirmed do not belong here.
 *  - A piece with no close photography has no entry, and its page simply doesn't
 *    show the section.
 */

export interface CraftPoint {
  id: string;
  /** Which part of the garment, in the words a customer would use. */
  label: string;
  note: string;
  /** Position on the base photograph, in percent from its top-left corner. */
  x: number;
  y: number;
}

export interface CraftStudy {
  /** Full-length photograph the points sit on. */
  base: string;
  /** width / height of `base`. */
  aspect: number;
  points: CraftPoint[];
  /** Views the main gallery doesn't have. No point on the base photo. */
  extra?: { id: string; label: string; note: string }[];
}

export function craftImage(slug: string, id: string): string {
  return `/atelier/craft/${slug}/${id}`;
}

export const CRAFT: Record<string, CraftStudy> = {
  "gold-zardozi-bridal-lehenga": {
    base: "/products/gold-zardozi-bridal-lehenga/01.jpg",
    aspect: 2 / 3,
    points: [
      { id: "pleats", label: "Shoulder and sleeve", note: "Narrow pleats run unbroken from the shoulder and close into the beadwork at the bust.", x: 38, y: 24 },
      { id: "bodice", label: "Bodice embroidery", note: "Petals outlined in seed beads and filled with gold thread and sequins, rising in points along the pleats.", x: 51, y: 30 },
      { id: "yoke", label: "Skirt yoke", note: "The densest work on the piece: raised leaves, coiled cord and sequins from waist to hip.", x: 45, y: 46 },
      { id: "tiers", label: "Drape", note: "Below the yoke the skirt is left plain, so the folds do the talking.", x: 60, y: 63 },
      { id: "hem", label: "Hem", note: "A firm edge holds the flare open and lets the last tier stand away from the floor.", x: 40, y: 91 },
    ],
  },
  "champagne-rose-embellished-set": {
    base: "/products/champagne-rose-embellished-set/01.jpg",
    aspect: 2 / 3,
    points: [
      { id: "strap", label: "Strap", note: "Beads and sequins cover the strap edge to edge, front to shoulder.", x: 42.5, y: 25.5 },
      { id: "bustier", label: "Bustier embroidery", note: "Beaded lattice over the cups, set stones down the centre panels.", x: 51, y: 34 },
      { id: "belt", label: "Jewelled belt", note: "A separate band of set stones between blouse and skirt.", x: 46, y: 41.4 },
      { id: "brocade", label: "Brocade panel", note: "Rose brocade across the hip, its woven pattern visible up close.", x: 45, y: 48 },
      { id: "organza", label: "Organza skirt", note: "Sheer champagne organza, layered for volume rather than weight.", x: 47, y: 76 },
    ],
  },
  "royal-blue-embellished-saree": {
    base: "/products/royal-blue-embellished-saree/06.jpg",
    aspect: 2 / 3,
    points: [
      { id: "neckline", label: "Neckline", note: "A sweetheart neckline edged in square-set beads.", x: 55, y: 37 },
      { id: "sleeve", label: "Cap sleeve", note: "Bead and sequin work carries on over the shoulder in bands.", x: 71, y: 29 },
      { id: "buti", label: "Scattered motifs", note: "Small beaded sprays are worked one by one across the plain cobalt silk.", x: 50, y: 57 },
      { id: "border", label: "Border", note: "The same square beads finish the edge of the drape, all the way down.", x: 58, y: 80 },
    ],
  },
  "sage-pearl-coord": {
    base: "/products/sage-pearl-coord/02.jpg",
    aspect: 2 / 3,
    points: [
      { id: "scallop", label: "Scalloped neckline", note: "Each scallop is outlined in dark beads and carries its own mirrored flower.", x: 57, y: 39 },
      { id: "beadwork", label: "Beadwork", note: "Rows of pearl, pink and blue beads follow the panels of the bodice.", x: 58, y: 45 },
      { id: "waist", label: "Tied waist", note: "A soft self-tie in the trouser fabric, with small flowers dotted below.", x: 59, y: 54 },
      { id: "flowers", label: "Trailing flowers", note: "Embroidered stems climb from the hem of each leg.", x: 60, y: 85 },
    ],
  },
  "teal-mirror-drape": {
    base: "/products/teal-mirror-drape/01.jpg",
    aspect: 2 / 3,
    points: [
      { id: "collar", label: "Embroidered collar", note: "Overlapping scallops of silver beadwork, shaped to a V at the front.", x: 54, y: 33 },
      { id: "sleeve", label: "Sleeve", note: "Rippled edges run the full length of a sheer bishop sleeve.", x: 43, y: 43 },
      { id: "waist", label: "Waist", note: "One clean seam at the waist. Everything else is satin.", x: 55, y: 42.5 },
      { id: "leg", label: "Wide leg", note: "The satin falls straight from the hip and breaks on the floor.", x: 58, y: 80 },
    ],
  },
  "coral-silk-drape-set": {
    base: "/products/coral-silk-drape-set/01.jpg",
    aspect: 2 / 3,
    points: [
      { id: "panel", label: "Embroidered panel", note: "Leaf motifs in deeper coral, edged in gold and worked across one side only.", x: 54, y: 42 },
      { id: "cuff", label: "Cuff", note: "The panel's embroidery is repeated at the wrist.", x: 62.5, y: 52 },
      { id: "hem", label: "Asymmetric hem", note: "Crushed silk, cut longer on one side.", x: 59, y: 77 },
      { id: "dupatta", label: "Dupatta", note: "An ombré silk that runs from coral to pale pink.", x: 29, y: 81 },
    ],
  },
  "citrine-floral-anarkali-set": {
    base: "/products/citrine-floral-anarkali-set/01.jpg",
    aspect: 3 / 4,
    points: [
      { id: "neckline", label: "Neckline", note: "A V neckline banded in beads and coloured thread.", x: 50, y: 37 },
      { id: "sleeve", label: "Gathered sleeve", note: "Gathered at the crown and held by an embroidered band.", x: 67, y: 39 },
      { id: "threadwork", label: "Floral threadwork", note: "Stems, leaves and petals are stitched over the silk in several colours.", x: 50, y: 56 },
      { id: "hem", label: "Hem and cuff", note: "The edge is scalloped to follow the embroidery.", x: 40, y: 73 },
    ],
  },
  "tassel-work-lehenga": {
    base: "/products/tassel-work-lehenga/02.jpg",
    aspect: 4 / 5,
    points: [
      { id: "border", label: "Dupatta border", note: "A red and gold border with a scalloped edge frames the sheer dupatta.", x: 61, y: 60 },
      { id: "sequins", label: "Blouse and skirt", note: "Lines of sequins curve with the panels, with red stones set where they meet.", x: 42, y: 74 },
    ],
  },
  "auspicious-hue-lehenga": {
    base: "/products/auspicious-hue-lehenga/01.jpg",
    aspect: 3 / 4,
    points: [
      { id: "neck", label: "Halter neckline", note: "A high halter neck, beaded right to its edge.", x: 49, y: 29 },
      { id: "mirror", label: "Mirror-work", note: "Cut mirrors sit inside dense teal and gunmetal beadwork.", x: 48, y: 33.5 },
      { id: "waistband", label: "Waistband", note: "The same mirror-work closes the crushed-silk skirt at the waist.", x: 48, y: 41 },
    ],
  },
  "emerald-anarkali": {
    base: "/products/emerald-anarkali/02.jpg",
    aspect: 1080 / 1433,
    points: [
      { id: "neckline", label: "Neckline", note: "A wide scoop banded in silver embroidery.", x: 54, y: 36 },
      { id: "cuff", label: "Cuff", note: "Mirrored cuffs finish a full-length sleeve.", x: 36, y: 63 },
    ],
  },
  "sand-organza-dupatta": {
    base: "/products/sand-organza-dupatta/01.jpg",
    aspect: 4 / 5,
    points: [
      { id: "panel", label: "Front panel", note: "A woven check panel dotted with small gold motifs, under an embellished neckline.", x: 52, y: 37 },
      { id: "tassels", label: "Tassel hem", note: "Beaded tassels are spaced along the hem and move as you walk.", x: 52, y: 55 },
    ],
  },
  "emerald-mirrorwork-shirt-dress": {
    base: "/atelier/craft/emerald-mirrorwork-shirt-dress/base",
    aspect: 9 / 16,
    points: [
      { id: "collar", label: "Collar and yoke", note: "Mirrors are scattered over the yoke, with a beaded line along each flap.", x: 51, y: 33 },
      { id: "sleeve", label: "Sleeve", note: "Bishop sleeves, gathered into a deep cuff and dotted with mirrors.", x: 28, y: 47 },
      { id: "fringe", label: "Fringe", note: "A long fringe finishes the hem.", x: 60, y: 84 },
    ],
    extra: [{ id: "side", label: "Side view", note: "The drawstring waist, seen from the side." }],
  },
  "blush-sequin-floral-lehenga": {
    base: "/atelier/craft/blush-sequin-floral-lehenga/base",
    aspect: 9 / 16,
    points: [
      { id: "blouse", label: "Blouse embroidery", note: "Sequins, beads and thread laid in patches of pink, green and gold.", x: 54, y: 44 },
      { id: "sleeve", label: "Puff sleeve", note: "The embroidery covers the sleeve from crown to hem.", x: 73, y: 43 },
      { id: "skirt", label: "Organza skirt", note: "Fine, matte organza, gathered into a satin waistband.", x: 54, y: 70 },
    ],
    extra: [{ id: "side", label: "Side view", note: "Sleeve volume and waistline in profile." }],
  },
  "peach-striped-embroidered-set": {
    base: "/atelier/craft/peach-striped-embroidered-set/base",
    aspect: 9 / 16,
    points: [
      { id: "corset", label: "Corset top", note: "Vertical lines of sequins follow the seams to a pointed waist.", x: 50, y: 58 },
      { id: "frill", label: "Shoulder frill", note: "Scalloped frills worked in beads, thread and small flowers.", x: 67, y: 48 },
      { id: "lacing", label: "Side lacing", note: "Laced at the side and back.", x: 61, y: 61 },
    ],
    extra: [{ id: "back", label: "Back view", note: "The laced back and the full width of the trousers." }],
  },
  "ivory-sequin-cutout-set": {
    base: "/atelier/craft/ivory-sequin-cutout-set/base",
    aspect: 9 / 16,
    points: [
      { id: "cutout", label: "Cut-out", note: "A single opening under an embroidered bodice.", x: 51, y: 37 },
      { id: "sequins", label: "Sequin lines", note: "Strands of sequins and beads run down each panel to a scalloped hem.", x: 44, y: 47 },
      { id: "trouser", label: "Trousers", note: "Satin trousers, flared below the knee, with beads scattered near the hem.", x: 44, y: 80 },
    ],
    extra: [{ id: "tie", label: "Back view", note: "The top ties at the back with a fine satin cord." }],
  },
};
