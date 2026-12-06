import { useState } from "react";

export type CountChange = "up" | "down" | null;

/** useCountChange reports the direction of the latest change to `count` after mount. */
export function useCountChange(count: number): CountChange {
  const [seen, setSeen] = useState<{ count: number; change: CountChange }>({
    count,
    change: null,
  });
  if (seen.count !== count) setSeen({ count, change: count > seen.count ? "up" : "down" });
  return seen.change;
}
