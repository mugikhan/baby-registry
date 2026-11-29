import { z } from "zod";

const ReserveResponseSchema = z.object({ result: z.enum(["created", "already"]) });

export type ReserveOutcome =
  | { kind: "reserved" }
  | { kind: "taken" }
  | { kind: "signed-out" }
  | { kind: "failed" };

export async function postReserve({
  itemId,
  name,
}: {
  itemId: number;
  name?: string;
}): Promise<ReserveOutcome> {
  try {
    const response = await fetch("/api/claims", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ itemId, name }),
    });
    if (response.status === 409) return { kind: "taken" };
    if (response.status === 401) return { kind: "signed-out" };
    if (!response.ok) return { kind: "failed" };
    const parsed = ReserveResponseSchema.safeParse(await response.json());
    return parsed.success ? { kind: "reserved" } : { kind: "failed" };
  } catch {
    return { kind: "failed" };
  }
}
