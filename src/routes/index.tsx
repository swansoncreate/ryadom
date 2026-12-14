import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useState } from "react";
import { readSession } from "@/server/auth/current";

export const Route = createFileRoute("/")({
  beforeLoad: async () => {
    const session = await readSession();
    if (session.kind !== "user") throw redirect({ to: "/login" });
    return session;
  },
  component: HomePage,
});

function HomePage() {
  const [pending, setPending] = useState(false);

  async function logout() {
    setPending(true);
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.assign("/login");
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-bg px-5 py-10 text-fg">
      <section className="w-full max-w-md rounded-card bg-surface p-8 shadow-card">
        <p className="text-sm font-semibold text-accent">Симулятор знакомств</p>
        <h1 className="mt-2 text-[26px] font-semibold leading-tight">Рядом</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-muted">
          Вы вошли. Колода анкет появится следующим шагом.
        </p>
        <Link
          to="/settings/style"
          className="mt-6 inline-flex h-12 items-center rounded-control bg-accent px-5 text-[15px] font-semibold text-on-accent"
        >
          Стиль фото
        </Link>
        <button
          type="button"
          onClick={() => void logout()}
          disabled={pending}
          className="mt-6 h-12 rounded-control border border-line-strong px-5 text-[15px] font-semibold disabled:opacity-60"
        >
          Выйти
        </button>
      </section>
    </main>
  );
}
