import { createFileRoute } from "@tanstack/react-router";
import { monitorResponse } from "@/lib/product/monitor.server";

export const Route = createFileRoute("/api/monitor")({
  server: { handlers: { GET: ({ request }) => monitorResponse(request) } },
});
