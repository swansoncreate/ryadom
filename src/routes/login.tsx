import { createFileRoute, redirect } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { readSession } from "@/server/auth/current";

export const Route = createFileRoute("/login")({
  beforeLoad: async () => {
    const session = await readSession();
    if (session.kind === "user") throw redirect({ to: "/" });
    return session;
  },
  component: LoginPage,
});

function LoginPage() {
  const session = Route.useRouteContext();
  const [error, setError] = useState<string | null>(
    session.kind === "unconfigured" ? session.error : null,
  );
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const password = String(new FormData(event.currentTarget).get("password") ?? "");
    const response = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ password }),
    });
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    if (!response.ok) {
      setError(body?.error ?? "Не удалось войти.");
      setPending(false);
      return;
    }
    window.location.assign("/");
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-bg px-5 py-10 text-fg">
      <form onSubmit={onSubmit} className="w-full max-w-md rounded-card bg-surface p-8 shadow-card">
        <p className="text-sm font-semibold text-accent">Симулятор знакомств</p>
        <h1 className="mt-2 text-[26px] font-semibold leading-tight">Рядом</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-muted">
          Вход для владельца. Один пароль, без регистрации.
        </p>
        <label className="mt-6 block text-sm font-semibold" htmlFor="password">
          Пароль
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className="mt-2 h-12 w-full rounded-control border border-line-strong bg-fill px-4 text-[15px] outline-none"
        />
        {error ? (
          <p className="mt-3 text-sm text-accent" role="alert">
            {error}
          </p>
        ) : null}
        <button
          type="submit"
          disabled={pending}
          className="mt-6 h-12 w-full rounded-control bg-accent text-[15px] font-semibold text-on-accent hover:bg-accent-hover disabled:opacity-60"
        >
          {pending ? "Входим…" : "Войти"}
        </button>
      </form>
    </main>
  );
}
