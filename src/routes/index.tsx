import { createFileRoute, redirect } from "@tanstack/react-router";
import { Deck } from "@/components/deck";
import { AppShell } from "@/components/shell";
import { readSession } from "@/server/auth/current";
import { loadDeckPage } from "@/server/deck/load";

export const Route = createFileRoute("/")({
  beforeLoad: async () => {
    const session = await readSession();
    if (session.kind !== "user") throw redirect({ to: "/login" });
  },
  loader: () => loadDeckPage(),
  component: DeckPage,
});

function DeckPage() {
  const state = Route.useLoaderData();
  return (
    <AppShell active="deck">
      <Deck
        initial={
          state ?? {
            cards: [],
            total: 0,
            filters: {},
            generating: false,
            error: null,
          }
        }
      />
    </AppShell>
  );
}
