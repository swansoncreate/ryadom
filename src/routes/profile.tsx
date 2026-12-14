import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useState } from "react";
import { AppShell } from "@/components/shell";
import { readSession } from "@/server/auth/current";

export const Route = createFileRoute("/profile")({
  beforeLoad: async () => {
    const session = await readSession();
    if (session.kind !== "user") throw redirect({ to: "/login" });
  },
  component: ProfilePage,
});

function ProfilePage() {
  const [pending, setPending] = useState(false);

  async function logout() {
    setPending(true);
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.assign("/login");
  }

  return (
    <AppShell active="profile">
      <main className="px-5 py-8">
        <h1 className="text-[26px] font-semibold">Профиль</h1>
        <p className="mt-3 text-[15px] text-muted">Илья</p>
        <Link
          to="/settings/style"
          className="mt-6 inline-flex h-11 items-center text-[15px] font-semibold text-accent"
        >
          Стиль фото
        </Link>
        <div>
          <button
            type="button"
            onClick={() => void logout()}
            disabled={pending}
            className="mt-6 h-11 rounded-control border border-line-strong px-5 text-[15px] font-semibold"
          >
            Выйти
          </button>
        </div>
      </main>
    </AppShell>
  );
}
