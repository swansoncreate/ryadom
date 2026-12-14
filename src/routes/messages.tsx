import { createFileRoute, redirect } from "@tanstack/react-router";
import { AppShell } from "@/components/shell";
import { readSession } from "@/server/auth/current";

export const Route = createFileRoute("/messages")({
  beforeLoad: async () => {
    const session = await readSession();
    if (session.kind !== "user") throw redirect({ to: "/login" });
  },
  component: MessagesPage,
});

function MessagesPage() {
  return (
    <AppShell active="messages">
      <main className="px-5 py-8">
        <h1 className="text-[26px] font-semibold">Сообщения</h1>
        <p className="mt-3 max-w-md text-[15px] text-muted">Здесь появятся мэтчи и переписка.</p>
      </main>
    </AppShell>
  );
}
