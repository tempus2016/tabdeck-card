import { afterEach, describe, expect, it } from "vitest";
import { leftView } from "./view-left";

afterEach(() => {
  document.body.innerHTML = "";
});

// A card inside a column inside a hui-view, optionally through a shadow root.
function build(shadow = false) {
  const view = document.createElement("hui-view");
  const column = document.createElement("div");
  const card = document.createElement("div");
  column.appendChild(card);
  (shadow ? view.attachShadow({ mode: "open" }) : view).appendChild(column);
  document.body.appendChild(view);
  return { view, column, card };
}

describe("leftView", () => {
  it("is true when the whole view was removed, also through a shadow root", () => {
    for (const shadow of [false, true]) {
      const { view, card } = build(shadow);
      view.remove();
      expect(leftView(card)).toBe(true);
    }
  });

  it("is true when something above the view was removed", () => {
    const { view, card } = build();
    const panel = document.createElement("div");
    document.body.appendChild(panel);
    panel.appendChild(view);
    panel.remove();
    expect(leftView(card)).toBe(true);
  });

  it("is false when only the card or its column was removed", () => {
    const a = build(true);
    a.card.remove();
    expect(leftView(a.card)).toBe(false);
    const b = build(true);
    b.column.remove();
    expect(leftView(b.card)).toBe(false);
  });

  it("is false while the view is on the page, and without a view", () => {
    expect(leftView(build().card)).toBe(false);
    expect(leftView(document.createElement("div"))).toBe(false);
  });
});
