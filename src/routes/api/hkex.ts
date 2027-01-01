import { createFileRoute } from "@tanstack/react-router";
import { hkexResponse } from "@/lib/product/hkex.server";

export const Route = createFileRoute("/api/hkex")({
  server: { handlers: { GET: ({ request }) => hkexResponse(request) } },
});
