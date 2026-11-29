import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { settings } from "@/db/schema";
import { getServerConfig } from "@/server/config";
import { readCurrentPin } from "@/server/pin-store";

const DEFAULT_TITLE = "Ayesha & Mughees";

export function possessive(title: string): string {
  return /s$/i.test(title) ? `${title}'` : `${title}'s`;
}

export function buildInviteText(input: { title: string; origin: string; pin: string }): string {
  return `You're invited to ${possessive(input.title)} baby shower on 30 Jan 2027. See the gift list and pick something: ${input.origin}/ The family PIN is ${input.pin}.`;
}

export async function getInviteText(): Promise<string> {
  const config = getServerConfig();
  const row = await getDb().query.settings.findFirst({ where: eq(settings.id, 1) });
  return buildInviteText({
    title: row?.title ?? DEFAULT_TITLE,
    origin: config.guestOrigin,
    pin: await readCurrentPin({
      db: getDb(),
      familyPin: config.familyPin,
      secret: config.sessionSecret,
    }),
  });
}
