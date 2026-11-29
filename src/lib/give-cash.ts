import { z } from "zod";

const GiveCashResponseSchema = z.object({
  result: z.enum(["created", "already"]),
  cashNote: z.string(),
});

const FieldErrorsSchema = z.object({ errors: z.record(z.string(), z.string()) });

export type GiveCashOutcome =
  | { kind: "given"; cashNote: string }
  | { kind: "invalid"; message: string }
  | { kind: "gone" }
  | { kind: "signed-out" }
  | { kind: "failed" };

export async function postGiveCash({
  itemId,
  name,
  email,
  message,
  confirm,
}: {
  itemId: number;
  name?: string;
  email?: string;
  message?: string;
  confirm?: boolean;
}): Promise<GiveCashOutcome> {
  try {
    const response = await fetch("/api/funds", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ itemId, name, email, message, confirm }),
    });
    if (response.status === 404) return { kind: "gone" };
    if (response.status === 401) return { kind: "signed-out" };
    const json: unknown = await response.json();
    if (response.status === 400) {
      const parsed = FieldErrorsSchema.safeParse(json);
      const message = parsed.success ? Object.values(parsed.data.errors)[0] : undefined;
      return message ? { kind: "invalid", message } : { kind: "failed" };
    }
    if (!response.ok) return { kind: "failed" };
    const parsed = GiveCashResponseSchema.safeParse(json);
    return parsed.success ? { kind: "given", cashNote: parsed.data.cashNote } : { kind: "failed" };
  } catch {
    return { kind: "failed" };
  }
}
