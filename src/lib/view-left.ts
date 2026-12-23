// Home Assistant keeps opened views in memory: leaving a view takes its whole
// <hui-view> off the page, and coming back attaches the same element again. It
// also detaches and re-attaches single cards while it lays a view out.

// For a card that was just detached: whether its whole view left the page.
// Going up (through shadow roots) from a card that was only moved ends before
// a <hui-view>, or reaches one that's still on the page.
export function leftView(card: Node): boolean {
  let node: Node | null = card;
  while (node) {
    if (node instanceof Element && node.tagName === "HUI-VIEW") return !node.isConnected;
    node = node.parentNode ?? (node as ShadowRoot).host ?? null;
  }
  return false;
}
