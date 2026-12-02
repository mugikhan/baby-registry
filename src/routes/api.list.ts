import { createFileRoute } from "@tanstack/react-router";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { settings } from "@/db/schema";
import { parseHomePage, withoutSuggest } from "@/lib/home-page";
import { getServerConfig } from "@/server/config";
import { getGuestList } from "@/server/guest-list";

export const Route = createFileRoute("/api/list")({
  server: {
    handlers: {
      GET: async () => {
        const db = getDb();
        const [row, list] = await Promise.all([
          db.query.settings.findFirst({ where: eq(settings.id, 1) }),
          getGuestList({ db }),
        ]);
        const { suggestionsEnabled } = getServerConfig();
        const homePage = parseHomePage(row?.homePage ?? "");
        return Response.json(
          {
            title: row?.title ?? "Ayesha & Mughees",
            welcome: row?.welcome ?? "",
            homePage: suggestionsEnabled ? homePage : withoutSuggest(homePage),
            suggestionsEnabled,
            ...list,
          },
          { headers: { "Cache-Control": "no-store" } },
        );
      },
    },
  },
});
