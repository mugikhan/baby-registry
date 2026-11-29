import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/admin/activity")({
  ssr: false,
  component: () => <h1>Activity</h1>,
});
