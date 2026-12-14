import { createFileRoute } from "@tanstack/react-router";
import { withUser } from "@/server/auth/guard";
import { deckState, retryDeck } from "@/server/deck/deck";

export const Route = createFileRoute("/api/deck")({
  server: {
    handlers: {
      GET: ({ request }) => withUser(request, () => deckState()),
      POST: ({ request }) => withUser(request, () => retryDeck()),
    },
  },
});
