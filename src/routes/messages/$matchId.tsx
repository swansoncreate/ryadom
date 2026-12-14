import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { readSession } from "@/server/auth/current";

export const Route = createFileRoute("/messages/$matchId")({
  beforeLoad: async () => {
    const session = await readSession();
    if (session.kind !== "user") throw redirect({ to: "/login" });
  },
  component: ChatPlaceholder,
});

function ChatPlaceholder() {
  return (
    <main className="min-h-dvh bg-bg px-5 py-8">
      <Link to="/messages" className="text-sm text-muted">
        Назад
      </Link>
      <h1 className="mt-4 text-[26px] font-semibold">Чат</h1>
      <p className="mt-3 text-[15px] text-muted">Переписка появится следующим шагом.</p>
    </main>
  );
}
