import { createFileRoute } from "@tanstack/react-router";
import { withUser } from "@/server/auth/guard";
import { deckState, saveFilters } from "@/server/deck/deck";

export const Route = createFileRoute("/api/filters")({
  server: {
    handlers: {
      GET: ({ request }) => withUser(request, () => deckState()),
      POST: async ({ request }) => {
        const body = (await request.json().catch(() => null)) as { filters?: unknown } | null;
        return withUser(request, () => saveFilters(body?.filters ?? body));
      },
    },
  },
});
