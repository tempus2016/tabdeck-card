import { describe, it, expect } from "vitest";
import { revealDelta } from "./bar-reveal";

// A bar on screen from 100 to 500, with a 32 px margin.
const delta = (left: number, right: number, rtl = false) => revealDelta(100, 500, left, right, 32, rtl);

describe("revealDelta", () => {
  it("does not move for a tab inside the margins", () => {
    expect(delta(200, 300)).toBe(0);
    expect(delta(132, 468)).toBe(0);
  });

  it("scrolls back to a tab off the left", () => {
    expect(delta(-50, 50)).toBe(-182);
  });

  it("scrolls on to a tab off the right", () => {
    expect(delta(520, 620)).toBe(152);
  });

  it("moves a visible tab out of the margin", () => {
    expect(delta(110, 210)).toBe(-22);
    expect(delta(390, 490)).toBe(22);
  });

  it("shows the leading edge of a tab wider than the space", () => {
    expect(delta(300, 700)).toBe(168);
    expect(delta(0, 400)).toBe(-132);
  });

  it("right-to-left: same screen direction, and a wide tab leads with its right edge", () => {
    expect(delta(-50, 50, true)).toBe(-182);
    expect(delta(520, 620, true)).toBe(152);
    expect(delta(0, 400, true)).toBe(-68);
    expect(delta(300, 700, true)).toBe(232);
  });
});
