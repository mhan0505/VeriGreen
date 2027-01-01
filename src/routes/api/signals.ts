import { createFileRoute } from "@tanstack/react-router";
import { signalsResponse } from "@/lib/product/signals.server";

export const Route = createFileRoute("/api/signals")({
  server: { handlers: { GET: signalsResponse } },
});
