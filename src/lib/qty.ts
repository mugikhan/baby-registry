export const QTY_MIN = 1;
export const QTY_MAX = 50;
export const QTY_PICKS = [1, 2, 3, 4, 6, 10] as const;

/** parseQty reads a whole number from typed text, or returns undefined. */
export function parseQty(raw: string): number | undefined {
  return /^\d{1,3}$/.test(raw.trim()) ? Number(raw) : undefined;
}

/** stepQty moves the typed quantity by delta and keeps it between 1 and 50. */
export function stepQty(raw: string, delta: number): number {
  const current = parseQty(raw);
  if (current === undefined) return QTY_MIN;
  return Math.min(QTY_MAX, Math.max(QTY_MIN, current + delta));
}
