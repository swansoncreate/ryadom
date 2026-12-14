import { createFileRoute } from "@tanstack/react-router";
import { withUser } from "@/server/auth/guard";
import { loadDeck } from "@/server/deck/deck";

export const Route = createFileRoute("/api/deck")({
  server: {
    handlers: {
      GET: ({ request }) => withUser(request, () => loadDeck().then((cards) => ({ cards }))),
    },
  },
});
