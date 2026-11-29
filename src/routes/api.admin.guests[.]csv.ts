import { createFileRoute } from "@tanstack/react-router";
import { getDb } from "@/db";
import { formatSaDate } from "@/lib/admin-guests";
import { forbidden, getAdminEmail } from "@/server/admin/http";
import { guestsToCsv, listGuests } from "@/server/admin/guests";

export const Route = createFileRoute("/api/admin/guests.csv")({
  server: {
    handlers: {
      GET: async ({ context }) => {
        if (!getAdminEmail(context)) return forbidden();
        const csv = guestsToCsv(await listGuests({ db: getDb() }));
        return new Response(csv, {
          headers: {
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition": `attachment; filename="guests-${formatSaDate(Date.now())}.csv"`,
            "Cache-Control": "no-store",
          },
        });
      },
    },
  },
});
