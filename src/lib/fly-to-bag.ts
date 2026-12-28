/**
 * Carries a copy of the garment photograph to the bag icon, then resolves.
 *
 * Purely a confirmation of something that has already happened: the item is in
 * the bag before this is called, so a missing element, reduced motion or an
 * interrupted animation just means the drawer opens a moment sooner.
 */
export async function flyToBag(from: Element | null | undefined): Promise<void> {
  const target = [...document.querySelectorAll("[data-bag]")].find((el) => el.getClientRects().length > 0);
  const image = from instanceof HTMLImageElement ? from : from?.querySelector("img");
  if (!target || !image || matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const a = image.getBoundingClientRect();
  const b = target.getBoundingClientRect();
  if (a.width === 0 || a.bottom < 0 || a.top > innerHeight) return;

  const width = Math.min(a.width, 220);
  const ghost = document.createElement("img");
  ghost.src = image.currentSrc || image.src;
  ghost.alt = "";
  ghost.setAttribute("aria-hidden", "true");
  Object.assign(ghost.style, {
    position: "fixed",
    left: `${a.left + (a.width - width) / 2}px`,
    top: `${Math.max(a.top, 80)}px`,
    width: `${width}px`,
    aspectRatio: "4 / 5",
    objectFit: "cover",
    zIndex: "80",
    pointerEvents: "none",
  });
  document.body.append(ghost);

  const g = ghost.getBoundingClientRect();
  const dx = b.left + b.width / 2 - (g.left + g.width / 2);
  const dy = b.top + b.height / 2 - (g.top + g.height / 2);
  try {
    await ghost.animate(
      [
        { transform: "none", opacity: 0.95 },
        { transform: `translate(${dx * 0.55}px, ${dy * 0.35}px) scale(0.5)`, opacity: 0.9, offset: 0.5 },
        { transform: `translate(${dx}px, ${dy}px) scale(0.06)`, opacity: 0.2 },
      ],
      { duration: 620, easing: "cubic-bezier(0.45, 0, 0.2, 1)" }
    ).finished;
  } catch {
    /* cancelled, e.g. by a navigation */
  } finally {
    ghost.remove();
  }
}
