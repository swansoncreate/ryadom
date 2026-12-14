import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useState } from "react";
import { AppShell } from "@/components/shell";
import { readSession } from "@/server/auth/current";
import { loadProfilePage } from "@/server/profile/load";

export const Route = createFileRoute("/profile")({
  beforeLoad: async () => {
    const session = await readSession();
    if (session.kind !== "user") throw redirect({ to: "/login" });
  },
  loader: () => loadProfilePage(),
  component: ProfilePage,
});

function ProfilePage() {
  const initial = Route.useLoaderData();
  const [name, setName] = useState(initial?.displayName ?? "Илья");
  const [bio, setBio] = useState(initial?.bio ?? "");
  const [city, setCity] = useState(initial?.city ?? "");
  const [interests, setInterests] = useState<string[]>(initial?.interests ?? []);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function save() {
    setPending(true);
    setError(null);
    setMessage(null);
    const response = await fetch("/api/profile", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ displayName: name, bio, city, interests }),
    });
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    setPending(false);
    if (!response.ok) {
      setError(body?.error ?? "Не удалось сохранить.");
      return;
    }
    setMessage("Сохранено. Персонажи увидят это в переписке.");
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.assign("/login");
  }

  return (
    <AppShell active="profile">
      <main className="mx-auto w-full max-w-lg px-5 py-8">
        <h1 className="text-[26px] font-semibold">Профиль</h1>
        <p className="mt-2 text-[15px] text-muted">
          Это ваша анкета. Персонажи могут на неё опираться.
        </p>
        <label className="mt-6 block text-sm font-semibold" htmlFor="name">
          Имя
        </label>
        <input
          id="name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          className="mt-2 h-12 w-full rounded-control border border-line-strong bg-surface px-4"
        />
        <label className="mt-4 block text-sm font-semibold" htmlFor="bio">
          О себе
        </label>
        <textarea
          id="bio"
          value={bio}
          onChange={(event) => setBio(event.target.value)}
          rows={4}
          className="mt-2 w-full rounded-control border border-line-strong bg-surface p-4 text-[15px]"
        />
        <label className="mt-4 block text-sm font-semibold" htmlFor="city">
          Город
        </label>
        <select
          id="city"
          value={city}
          onChange={(event) => setCity(event.target.value)}
          className="mt-2 h-12 w-full rounded-control border border-line-strong bg-surface px-3"
        >
          <option value="">Не выбран</option>
          {(initial?.cities ?? []).map((item) => (
            <option key={item.code} value={item.code}>
              {item.label}
            </option>
          ))}
        </select>
        <fieldset className="mt-4">
          <legend className="text-sm font-semibold">Интересы</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {(initial?.interestOptions ?? []).map((item) => {
              const on = interests.includes(item.code);
              return (
                <button
                  key={item.code}
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    setInterests((current) =>
                      on ? current.filter((code) => code !== item.code) : [...current, item.code],
                    )
                  }
                  className={`rounded-full px-3 py-1.5 text-sm ${on ? "bg-fg text-surface" : "bg-fill"}`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </fieldset>
        {error ? <p className="mt-4 text-sm text-accent">{error}</p> : null}
        {message ? <p className="mt-4 text-sm text-muted">{message}</p> : null}
        <button
          type="button"
          onClick={() => void save()}
          disabled={pending}
          className="mt-6 h-12 rounded-control bg-accent px-5 text-[15px] font-semibold text-on-accent disabled:opacity-60"
        >
          Сохранить
        </button>
        <div className="mt-8 flex items-center gap-5">
          <Link to="/settings/style" className="text-[15px] font-semibold text-accent">
            Стиль фото
          </Link>
          <button type="button" onClick={() => void logout()} className="text-[15px] text-muted">
            Выйти
          </button>
        </div>
      </main>
    </AppShell>
  );
}
