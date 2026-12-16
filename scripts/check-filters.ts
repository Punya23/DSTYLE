/**
 * Self-check for the collections filter model.
 *
 *   npx tsx scripts/check-filters.ts
 *
 * Covers the `?tags=` facet, which site links ("New Arrivals") depend on and
 * which once silently matched everything.
 */
import assert from "node:assert/strict";
import {
  EMPTY_FILTERS,
  activeFilterCount,
  applyFilters,
  computeFacets,
  filterChips,
  filtersFromQuery,
  queryFromFilters,
  DEFAULT_SORT,
} from "../src/components/store/FilterDrawer";
import type { Product } from "../src/types";

const product = (id: string, tags: string[], size: string) =>
  ({
    id,
    tags,
    basePrice: 12000,
    fabric: "Silk",
    material: null,
    skus: [{ size, color: "Gold", stock: 1, isActive: true }],
  }) as unknown as Product;

const products = [
  product("a", ["new"], "S"),
  product("b", ["new", "sale"], "M"),
  product("c", [], "M"),
];
const ids = (query: string) => applyFilters(products, filtersFromQuery(query)).map((p) => p.id);

// Narrowing: none, one tag, several tags (OR), combined with a facet (AND), unknown.
assert.deepEqual(ids(""), ["a", "b", "c"]);
assert.deepEqual(ids("tags=new"), ["a", "b"]);
assert.deepEqual(ids("tags=new,sale"), ["a", "b"]);
assert.deepEqual(ids("tags=new&size=M"), ["b"]);
assert.deepEqual(ids("tags=nope"), []);
assert.deepEqual(ids("tags="), ["a", "b", "c"]);

// Drawer counts are computed within the tagged set, not the whole catalogue.
const tagged = filtersFromQuery("tags=new");
assert.equal(computeFacets(products, tagged).sizes.find((s) => s.value === "M")?.count, 1);

// The tag is visible and removable, and removing it cleans the URL.
assert.equal(activeFilterCount(tagged), 1);
const [chip] = filterChips(tagged);
assert.equal(chip.label, "New Arrivals");
assert.deepEqual(chip.next, EMPTY_FILTERS);
assert.equal(queryFromFilters("tags=new&utm_source=ig", chip.next, DEFAULT_SORT), "utm_source=ig");
assert.equal(queryFromFilters("tags=new", tagged, DEFAULT_SORT), "tags=new");

console.log("filters: ok");
