import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { chipClass } from "@/components/chip";
import { fetchPendingSuggestions } from "@/lib/admin-api";
import { fetchAdminMe } from "@/lib/admin-me";

export const Route = createFileRoute("/admin")({
  ssr: false,
  loader: async () => {
    const me = await fetchAdminMe();
    const pending = me.suggestionsEnabled ? await fetchPendingSuggestions() : [];
    return {
      email: me.email,
      suggestionsEnabled: me.suggestionsEnabled,
      pendingCount: pending.length,
    };
  },
  head: () => ({ meta: [{ title: "Admin · Baby Khan" }] }),
  component: AdminLayout,
});

function AdminLayout() {
  const { email, suggestionsEnabled, pendingCount } = Route.useLoaderData();
  return (
    <>
      <main className="mx-auto max-w-[1120px] px-5 pt-8 pb-12">
        <p className="text-[16px] text-ocean-muted">Signed in as {email}</p>
        <nav aria-label="Admin" className="mt-3 flex flex-wrap gap-3">
          <Link
            to="/admin"
            search={{}}
            activeOptions={{ exact: true, includeSearch: false }}
            data-state="off"
            className={chipClass}
            activeProps={{ "data-state": "on" }}
          >
            Items
          </Link>
          <Link
            to="/admin/share"
            data-state="off"
            className={chipClass}
            activeProps={{ "data-state": "on" }}
          >
            Share invite
          </Link>
          <Link
            to="/admin/categories"
            data-state="off"
            className={chipClass}
            activeProps={{ "data-state": "on" }}
          >
            Categories
          </Link>
          <Link
            to="/admin/guests"
            data-state="off"
            className={chipClass}
            activeProps={{ "data-state": "on" }}
          >
            Guests
          </Link>
          {suggestionsEnabled ? (
            <Link
              to="/admin/suggestions"
              data-state="off"
              className={chipClass}
              activeProps={{ "data-state": "on" }}
            >
              Suggestions
              {pendingCount > 0 ? (
                <span className="ml-2 rounded-full bg-airmail-deep px-2 py-0.5 text-[14px] font-bold text-white">
                  {pendingCount}
                  <span className="sr-only"> waiting</span>
                </span>
              ) : null}
            </Link>
          ) : null}
          <Link
            to="/admin/page"
            data-state="off"
            className={chipClass}
            activeProps={{ "data-state": "on" }}
          >
            Front page
          </Link>
          <Link
            to="/admin/settings"
            data-state="off"
            className={chipClass}
            activeProps={{ "data-state": "on" }}
          >
            Settings
          </Link>
          <Link
            to="/admin/activity"
            data-state="off"
            className={chipClass}
            activeProps={{ "data-state": "on" }}
          >
            Activity
          </Link>
        </nav>
        <Outlet />
      </main>
    </>
  );
}
