import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { AppShell } from "@/components/shell";
import { readSession } from "@/server/auth/current";
import { loadMatchesPage } from "@/server/matches/load";

export const Route = createFileRoute("/messages")({
  beforeLoad: async () => {
    const session = await readSession();
    if (session.kind !== "user") throw redirect({ to: "/login" });
  },
  loader: () => loadMatchesPage(),
  component: MessagesPage,
});

function MessagesPage() {
  const matches = Route.useLoaderData() ?? [];
  return (
    <AppShell active="messages">
      <main className="px-5 py-8">
        <h1 className="text-[26px] font-semibold">Сообщения</h1>
        {matches.length === 0 ? (
          <p className="mt-3 max-w-md text-[15px] text-muted">
            Когда симпатия взаимная, диалог появится здесь.
          </p>
        ) : null}
        <ul className="mt-4 space-y-2">
          {matches.map((match) => (
            <li key={match.id}>
              <Link
                to="/messages/$matchId"
                params={{ matchId: match.id }}
                className="flex items-center gap-3 rounded-card bg-surface p-3 shadow-card"
              >
                {match.photoUrl ? (
                  <img
                    src={match.photoUrl}
                    alt=""
                    className="h-14 w-14 rounded-card object-cover"
                  />
                ) : (
                  <span className="flex h-14 w-14 items-center justify-center rounded-card bg-fill text-muted">
                    ИИ
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">
                    {match.name}, {match.age}
                  </span>
                  <span className="block text-sm text-muted">
                    {match.new ? "Новый мэтч" : "Можно написать"}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </main>
    </AppShell>
  );
}
