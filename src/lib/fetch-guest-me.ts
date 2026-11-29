import { redirect } from "@tanstack/react-router";
import { GuestMeSchema, type GuestMe } from "./guest-me";

export async function fetchGuestMe(returnTo: string): Promise<GuestMe> {
  const response = await fetch("/api/me", { credentials: "same-origin" });
  if (response.status === 401) throw redirect({ to: "/pin", search: { next: returnTo } });
  if (!response.ok) throw new Error(`The guest request failed with ${response.status}`);
  return GuestMeSchema.parse(await response.json());
}
