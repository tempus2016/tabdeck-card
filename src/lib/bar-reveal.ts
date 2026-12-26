// How far to scroll the bar so a tab sits inside its margins (0 when it
// already does). All positions are on screen, so it works the same
// right-to-left. A tab too wide for the space shows its leading edge.
export function revealDelta(barLeft: number, barRight: number, left: number, right: number, margin: number, rtl: boolean): number {
  const before = left - barLeft - margin;
  const after = right - barRight + margin;
  if (after > before) return rtl ? after : before;
  return Math.min(before, Math.max(0, after));
}
