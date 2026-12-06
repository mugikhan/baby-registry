import { useState } from "react";

/** useBecameTrue is true only after `value` flips from false to true while mounted. */
export function useBecameTrue(value: boolean): boolean {
  const [seen, setSeen] = useState({ value, became: false });
  if (seen.value !== value) setSeen({ value, became: value });
  return seen.became;
}
