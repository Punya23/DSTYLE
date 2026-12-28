"use client";

import { useEffect, useRef } from "react";

/**
 * Open dialogs, innermost last. Several can be up at once (the sign-in modal
 * over the phone's purchase sheet, the size guide over either), and only the
 * one on top may answer the keyboard: two focus traps running together send
 * every Tab back to the first control.
 */
const stack: symbol[] = [];
let pageOverflow = "";

/**
 * The behaviour every hand-rolled drawer needs to count as a dialog: focus moves
 * in and stays in, Escape closes, the page behind stops scrolling, and focus
 * goes back to whatever opened it. Attach the returned ref to the panel, which
 * needs `tabIndex={-1}`.
 */
export function useDialog<T extends HTMLElement>(open: boolean, onClose: () => void) {
  const ref = useRef<T>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  useEffect(() => {
    if (!open) return;
    const me = Symbol();
    const opener = document.activeElement as HTMLElement | null;
    // One lock for however many dialogs are open, released by the last to close.
    if (stack.length === 0) {
      pageOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    }
    stack.push(me);
    // An autofocused field inside has already claimed focus; leave it there.
    if (!ref.current?.contains(opener)) ref.current?.focus({ preventScroll: true });

    const onKey = (e: KeyboardEvent) => {
      if (stack[stack.length - 1] !== me) return;
      if (e.key === "Escape") {
        // Other listeners see a handled key, so one press closes one dialog.
        e.stopImmediatePropagation();
        close.current();
        return;
      }
      if (e.key !== "Tab" || !ref.current) return;
      const items = [...ref.current.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input,select,textarea,[tabindex="0"]')].filter(
        (el) => el.getClientRects().length > 0
      );
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (!ref.current.contains(active)) first.focus();
      else if (e.shiftKey && (active === first || active === ref.current)) last.focus();
      else if (!e.shiftKey && active === last) first.focus();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      stack.splice(stack.indexOf(me), 1);
      if (stack.length === 0) document.body.style.overflow = pageOverflow;
      // The opener may be gone (a button that hides while its panel is open);
      // the start of the page's content beats being dropped on <body>.
      const back = opener?.isConnected && opener !== document.body ? opener : document.getElementById("main");
      back?.focus({ preventScroll: true });
    };
  }, [open]);

  return ref;
}
