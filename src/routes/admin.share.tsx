import { createFileRoute } from "@tanstack/react-router";
import { ShareCard } from "@/components/admin/ShareCard";
import { fetchAdminInvite } from "@/lib/admin-api";

export const Route = createFileRoute("/admin/share")({
  ssr: false,
  loader: () => fetchAdminInvite(),
  head: () => ({ meta: [{ title: "Share invite · Baby Khan" }] }),
  component: AdminShare,
});

function AdminShare() {
  const invite = Route.useLoaderData();
  return (
    <>
      <h1 className="mt-6 text-[34px] leading-[1.05] font-extrabold tracking-[-0.01em] text-ink">
        Share invite
      </h1>
      <ShareCard text={invite} />
    </>
  );
}
