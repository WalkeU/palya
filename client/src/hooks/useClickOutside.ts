import { useEffect, useRef, type RefObject } from "react";

// Closes a popup-like layer (modal, side panel, dropdown) when the user
// presses the pointer outside of it.
//
// Layers stack: only the most recently opened active layer reacts to an
// outside press. So a ConfirmDialog opened on top of a modal closes on its own
// without also closing the modal underneath, and a dropdown open inside a
// panel closes first, leaving the panel open until the next outside press.
//
// It listens to `pointerdown` (not `click`), so a text selection that starts
// inside a field and is released outside does not count as an outside press.
// Elements marked with `data-click-outside-ignore` (e.g. the toast stack)
// never count as outside.

interface Layer {
  ref: RefObject<HTMLElement | null>;
  handler: { current: () => void };
}

const layers: Layer[] = [];
let listening = false;

function handlePointerDown(e: PointerEvent) {
  // Only the primary button (or touch/pen contact) closes a layer.
  if (e.button !== 0) return;
  const top = layers[layers.length - 1];
  if (!top) return;
  const target = e.target;
  if (!(target instanceof Node)) return;
  // The pressed element may already be detached (e.g. a re-rendered button).
  if (!target.isConnected) return;
  if (target instanceof Element && target.closest("[data-click-outside-ignore]")) return;
  const el = top.ref.current;
  if (!el || el.contains(target)) return;
  top.handler.current();
}

export function useClickOutside(
  ref: RefObject<HTMLElement | null>,
  onOutside: () => void,
  enabled = true
) {
  // Kept in a ref so a new callback identity every render doesn't re-register
  // the layer (which would move it to the top of the stack).
  const handler = useRef(onOutside);
  handler.current = onOutside;

  useEffect(() => {
    if (!enabled) return;
    const layer: Layer = { ref, handler };
    layers.push(layer);
    if (!listening) {
      document.addEventListener("pointerdown", handlePointerDown);
      listening = true;
    }
    return () => {
      const i = layers.indexOf(layer);
      if (i !== -1) layers.splice(i, 1);
      if (layers.length === 0 && listening) {
        document.removeEventListener("pointerdown", handlePointerDown);
        listening = false;
      }
    };
  }, [ref, enabled]);
}
