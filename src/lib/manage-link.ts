import { z } from "zod";

const LinkResponseSchema = z.object({ url: z.url() });

export type LinkOutcome =
  | { kind: "ready"; url: string }
  | { kind: "signed-out" }
  | { kind: "failed" };

export async function requestManageLink(): Promise<LinkOutcome> {
  try {
    const response = await fetch("/api/me/link", { method: "POST", credentials: "same-origin" });
    if (response.status === 401) return { kind: "signed-out" };
    if (!response.ok) return { kind: "failed" };
    const parsed = LinkResponseSchema.safeParse(await response.json());
    return parsed.success ? { kind: "ready", url: parsed.data.url } : { kind: "failed" };
  } catch {
    return { kind: "failed" };
  }
}

export function whatsappShareUrl(manageUrl: string): string {
  return `https://wa.me/?text=${encodeURIComponent(`My baby shower gifts: ${manageUrl}`)}`;
}
