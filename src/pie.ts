export interface PieSlice {
  id: string;
  weight: number;
  start: number;
  end: number;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** 0% at the top, increasing clockwise, in the 0–100 range. */
export function pointerPercent(cx: number, cy: number, x: number, y: number): number {
  const angle = Math.atan2(x - cx, cy - y);
  const turn = angle < 0 ? angle + Math.PI * 2 : angle;
  return (turn / (Math.PI * 2)) * 100;
}

export function polar(cx: number, cy: number, radius: number, percent: number): { x: number; y: number } {
  const angle = (percent / 100) * Math.PI * 2 - Math.PI / 2;
  return { x: cx + radius * Math.cos(angle), y: cy + radius * Math.sin(angle) };
}

export function activeSlices(weights: { id: string; weight: number }[]): PieSlice[] {
  const live = weights.filter((row) => row.weight > 0);
  const total = live.reduce((sum, row) => sum + row.weight, 0);
  if (total <= 0) return [];
  let cursor = 0;
  return live.map((row, index) => {
    const share = index === live.length - 1 ? 100 - cursor : (row.weight / total) * 100;
    const start = cursor;
    cursor += share;
    return { id: row.id, weight: share, start, end: start + share };
  });
}

export function snapToIntegers(weights: number[]): number[] {
  if (weights.length === 0) return [];
  const total = weights.reduce((sum, value) => sum + Math.max(0, value), 0);
  if (total <= 0) return weights.map(() => 0);
  const raw = weights.map((value) => (Math.max(0, value) / total) * 100);
  const floors = raw.map((value) => Math.floor(value));
  let left = 100 - floors.reduce((sum, value) => sum + value, 0);
  const order = raw
    .map((value, index) => ({ index, frac: value - Math.floor(value) }))
    .sort((a, b) => b.frac - a.frac);
  const next = [...floors];
  for (const item of order) {
    if (left <= 0) break;
    next[item.index] += 1;
    left -= 1;
  }
  return next;
}

export function redistributePair(left: number, right: number, nextLeft: number): { left: number; right: number } {
  const pair = Math.max(0, left) + Math.max(0, right);
  const snapped = Math.round(clamp(nextLeft, 0, pair));
  return { left: snapped, right: pair - snapped };
}

/**
 * Move the boundary after `leftIndex` so the left slice follows the pointer.
 * Other slices stay put and the pair keeps its combined weight.
 */
export function dragBoundary(weights: number[], leftIndex: number, pointerPct: number): number[] {
  const n = weights.length;
  if (n < 2) return weights.map((value) => Math.max(0, value));
  const index = ((leftIndex % n) + n) % n;
  const rightIndex = (index + 1) % n;
  const start = weights.slice(0, index).reduce((sum, value) => sum + value, 0);
  let delta = pointerPct - start;
  if (delta < -50) delta += 100;
  if (delta > 150) delta -= 100;
  const pair = redistributePair(weights[index], weights[rightIndex], delta);
  return weights.map((value, i) => {
    if (i === index) return pair.left;
    if (i === rightIndex) return pair.right;
    return value;
  });
}

export function donutSlicePath(
  cx: number,
  cy: number,
  inner: number,
  outer: number,
  start: number,
  end: number,
): string {
  const span = end - start;
  if (span <= 0) return "";
  if (span >= 99.999) {
    const topOuter = polar(cx, cy, outer, 0);
    const botOuter = polar(cx, cy, outer, 50);
    const topInner = polar(cx, cy, inner, 0);
    const botInner = polar(cx, cy, inner, 50);
    return [
      `M ${topOuter.x} ${topOuter.y}`,
      `A ${outer} ${outer} 0 1 1 ${botOuter.x} ${botOuter.y}`,
      `A ${outer} ${outer} 0 1 1 ${topOuter.x} ${topOuter.y}`,
      `L ${topInner.x} ${topInner.y}`,
      `A ${inner} ${inner} 0 1 0 ${botInner.x} ${botInner.y}`,
      `A ${inner} ${inner} 0 1 0 ${topInner.x} ${topInner.y}`,
      "Z",
    ].join(" ");
  }
  const large = span > 50 ? 1 : 0;
  const outerStart = polar(cx, cy, outer, start);
  const outerEnd = polar(cx, cy, outer, end);
  const innerEnd = polar(cx, cy, inner, end);
  const innerStart = polar(cx, cy, inner, start);
  return [
    `M ${outerStart.x} ${outerStart.y}`,
    `A ${outer} ${outer} 0 ${large} 1 ${outerEnd.x} ${outerEnd.y}`,
    `L ${innerEnd.x} ${innerEnd.y}`,
    `A ${inner} ${inner} 0 ${large} 0 ${innerStart.x} ${innerStart.y}`,
    "Z",
  ].join(" ");
}

export const PIE_COLORS = [
  "#0c5c45",
  "#8a4508",
  "#1d4e89",
  "#9f1239",
  "#3f6212",
  "#6d28d9",
  "#0f766e",
  "#b45309",
  "#1e3a5f",
  "#854d0e",
  "#9a3412",
  "#365314",
  "#7c2d12",
];
