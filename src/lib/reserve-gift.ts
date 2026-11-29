import { z } from "zod";

const FieldErrorsSchema = z.object({ errors: z.record(z.string(), z.string()) });
const ReserveResponseSchema = z.object({ result: z.enum(["created", "already"]) });

export type ReserveOutcome =
  | { kind: "reserved" }
  | { kind: "taken" }
  | { kind: "invalid"; message: string }
  | { kind: "signed-out" }
  | { kind: "failed" };

export async function postReserve({
  itemId,
  name,
  email,
  confirm,
}: {
  itemId: number;
  name?: string | undefined;
  email?: string | undefined;
  confirm?: boolean | undefined;
}): Promise<ReserveOutcome> {
  try {
    const response = await fetch("/api/claims", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ itemId, name, email: email || undefined, confirm }),
    });
    if (response.status === 409) return { kind: "taken" };
    if (response.status === 401) return { kind: "signed-out" };
    if (response.status === 400) {
      const parsed = FieldErrorsSchema.safeParse(await response.json());
      const message = parsed.success ? parsed.data.errors["email"] : undefined;
      return message ? { kind: "invalid", message } : { kind: "failed" };
    }
    if (!response.ok) return { kind: "failed" };
    const parsed = ReserveResponseSchema.safeParse(await response.json());
    return parsed.success ? { kind: "reserved" } : { kind: "failed" };
  } catch {
    return { kind: "failed" };
  }
}
