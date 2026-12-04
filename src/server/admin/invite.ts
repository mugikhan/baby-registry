import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { settings } from "@/db/schema";
import { eventDate, formatShortDate, parseHomePage } from "@/lib/home-page";
import { getServerConfig } from "@/server/config";
import { readCurrentPin } from "@/server/pin-store";

const DEFAULT_TITLE = "Ayesha & Mughees";

export function possessive(title: string): string {
  return /s$/i.test(title) ? `${title}'` : `${title}'s`;
}

export function buildInviteText(input: {
  title: string;
  date: string | null;
  origin: string;
  pin: string;
}): string {
  const when = input.date ? ` on ${formatShortDate(input.date)}` : "";
  return `You're invited to ${possessive(input.title)} baby shower${when}. See the gift list and pick something: ${input.origin}/ The family PIN is ${input.pin}.`;
}

export async function getInviteText(): Promise<string> {
  const config = getServerConfig();
  const row = await getDb().query.settings.findFirst({ where: eq(settings.id, 1) });
  return buildInviteText({
    title: row?.title ?? DEFAULT_TITLE,
    date: row ? eventDate(parseHomePage(row.homePage).sections) : null,
    origin: config.guestOrigin,
    pin: await readCurrentPin({
      db: getDb(),
      familyPin: config.familyPin,
      secret: config.sessionSecret,
    }),
  });
}
