import { asc, eq } from "drizzle-orm";
import * as schema from "@/db/schema";
import { formatSaDate, type AdminChoice, type AdminGuest } from "@/lib/admin-guests";
import { issueOrganiserLink } from "../magic-links";
import type { AdminContext } from "./items";

const { auditLog, cashGifts, claims, guests, items } = schema;

type ReadContext = Pick<AdminContext, "db">;

export type ReleaseResult = { kind: "released" } | { kind: "not-found" };

type ChoiceTable = typeof claims | typeof cashGifts;

function selectChoices(db: ReadContext["db"], table: ChoiceTable) {
  return db
    .select({
      id: table.id,
      guestId: table.guestId,
      itemId: table.itemId,
      itemTitle: items.title,
      itemStatus: items.status,
      note: table.note,
      createdAt: table.createdAt,
    })
    .from(table)
    .innerJoin(items, eq(items.id, table.itemId))
    .orderBy(asc(table.createdAt), asc(table.id));
}

function groupByGuest(rows: (AdminChoice & { guestId: number })[]) {
  const byGuest = new Map<number, AdminChoice[]>();
  for (const { guestId, ...choice } of rows) {
    const list = byGuest.get(guestId) ?? [];
    list.push(choice);
    byGuest.set(guestId, list);
  }
  return byGuest;
}

/** Lists every guest with their choices, including those on draft and archived items. */
export async function listGuests({
  db,
  query = "",
}: ReadContext & { query?: string }): Promise<AdminGuest[]> {
  const [guestRows, claimRows, cashRows] = await Promise.all([
    db
      .select({ id: guests.id, name: guests.name, email: guests.email })
      .from(guests)
      .orderBy(asc(guests.name), asc(guests.id)),
    selectChoices(db, claims),
    selectChoices(db, cashGifts),
  ]);
  const claimsByGuest = groupByGuest(claimRows);
  const cashByGuest = groupByGuest(cashRows);
  const needle = query.trim().toLocaleLowerCase();
  return guestRows
    .filter((guest) => guest.name.toLocaleLowerCase().includes(needle))
    .map((guest) => ({
      ...guest,
      claims: claimsByGuest.get(guest.id) ?? [],
      cashGifts: cashByGuest.get(guest.id) ?? [],
    }));
}

export type LinkResult = { kind: "issued"; url: string } | { kind: "not-found" };

/** Issues a 7-day manage link. The audit row never holds the token. */
export async function issueGuestLink(
  { db, actorEmail, nowMs }: AdminContext,
  { id, origin }: { id: number; origin: string },
): Promise<LinkResult> {
  const [guest] = await db
    .select({ id: guests.id, name: guests.name })
    .from(guests)
    .where(eq(guests.id, id));
  if (!guest) return { kind: "not-found" };
  const token = await issueOrganiserLink({ db, guestId: guest.id, nowMs });
  await db.insert(auditLog).values({
    actorEmail,
    action: "guest.link",
    entity: "guest",
    entityId: guest.id,
    diffJson: JSON.stringify({ link: [null, "organiser, 7 days"] }),
    at: nowMs,
  });
  return { kind: "issued", url: `${origin}/m/${token}` };
}

type Kind = "claim" | "cash_gift";

async function findChoice({ db }: ReadContext, kind: Kind, id: number) {
  const table = kind === "claim" ? claims : cashGifts;
  const [row] = await db
    .select({ guestName: guests.name, itemTitle: items.title })
    .from(table)
    .innerJoin(guests, eq(guests.id, table.guestId))
    .innerJoin(items, eq(items.id, table.itemId))
    .where(eq(table.id, id));
  return row;
}

async function release(
  { db, actorEmail, nowMs }: AdminContext,
  { kind, id }: { kind: Kind; id: number },
): Promise<ReleaseResult> {
  const row = await findChoice({ db }, kind, id);
  if (!row) return { kind: "not-found" };
  const table = kind === "claim" ? claims : cashGifts;
  const diff = { guest: [row.guestName, null], item: [row.itemTitle, null] };
  await db.batch([
    db.delete(table).where(eq(table.id, id)),
    db.insert(auditLog).values({
      actorEmail,
      action: `${kind}.release`,
      entity: kind,
      entityId: id,
      diffJson: JSON.stringify(diff),
      at: nowMs,
    }),
  ]);
  return { kind: "released" };
}

export const releaseClaim = (context: AdminContext, { id }: { id: number }) =>
  release(context, { kind: "claim", id });

export const releaseCashGift = (context: AdminContext, { id }: { id: number }) =>
  release(context, { kind: "cash_gift", id });

const CSV_HEADER = ["guest", "email", "type", "item", "item status", "message", "date"];
const FORMULA_START = /^[=+\-@\t\r]/;

function csvCell(value: string): string {
  const safe = FORMULA_START.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** Builds the CSV with one row per choice, plus one row for a guest with none. */
export function guestsToCsv(list: AdminGuest[]): string {
  const rows: string[][] = [CSV_HEADER];
  for (const guest of list) {
    const base = [guest.name, guest.email ?? ""];
    const choices = [
      ...guest.claims.map((choice) => ["gift", choice] as const),
      ...guest.cashGifts.map((choice) => ["cash", choice] as const),
    ];
    if (choices.length === 0) rows.push([...base, "", "", "", "", ""]);
    for (const [type, choice] of choices) {
      rows.push([
        ...base,
        type,
        choice.itemTitle,
        choice.itemStatus,
        choice.note ?? "",
        formatSaDate(choice.createdAt),
      ]);
    }
  }
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
