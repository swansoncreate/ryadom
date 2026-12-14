import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { readSession } from "@/server/auth/current";
import { loadStylePage, sampleStylePrompt } from "@/server/style/load";
import { STYLE_PROMPT_LIMIT } from "@/domain/style";

type Version = { id: string; text: string; isActive: boolean; isDefault: boolean };
type Preview = { id: string; prompt: string; status: string };

export const Route = createFileRoute("/settings/style")({
  beforeLoad: async () => {
    const session = await readSession();
    if (session.kind !== "user") throw redirect({ to: "/login" });
  },
  loader: () => loadStylePage(),
  component: StylePage,
});

function StylePage() {
  const initial = Route.useLoaderData();
  const [text, setText] = useState(initial?.active?.text ?? "");
  const [versions, setVersions] = useState<Version[]>(initial?.versions ?? []);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [previews, setPreviews] = useState<Preview[]>([]);
  const [sample, setSample] = useState(initial?.sample ?? { first: "", second: "" });

  useEffect(() => {
    let cancelled = false;
    void sampleStylePrompt({ data: text })
      .then((next) => {
        if (!cancelled) setSample(next);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [text]);

  async function reload(nextText?: string) {
    const response = await fetch("/api/style");
    if (!response.ok) return;
    const body = (await response.json()) as { active: Version | null; versions: Version[] };
    setVersions(body.versions);
    if (nextText !== undefined) setText(nextText);
    else if (body.active) setText(body.active.text);
  }

  async function save() {
    setPending(true);
    setError(null);
    const response = await fetch("/api/style", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text }),
    });
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    setPending(false);
    if (!response.ok) {
      setError(body?.error ?? "Не удалось сохранить.");
      return;
    }
    await reload();
  }

  async function reset() {
    setPending(true);
    setError(null);
    const response = await fetch("/api/style/reset", { method: "POST" });
    setPending(false);
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { error?: string } | null;
      setError(body?.error ?? "Не удалось сбросить стиль.");
      return;
    }
    await reload();
  }

  async function activate(id: string) {
    setError(null);
    const response = await fetch("/api/style/activate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (!response.ok) return;
    await reload();
  }

  async function preview() {
    setPending(true);
    setError(null);
    setPreviews([]);
    const response = await fetch("/api/style/preview", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text }),
    });
    const body = (await response.json().catch(() => null)) as {
      jobId?: string;
      error?: string;
    } | null;
    if (!response.ok || !body?.jobId) {
      setPending(false);
      setError(body?.error ?? "Не удалось начать предпросмотр.");
      return;
    }
    for (let attempt = 0; attempt < 45; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      const jobResponse = await fetch(`/api/jobs/${body.jobId}`);
      const job = (await jobResponse.json().catch(() => null)) as {
        status?: string;
        error?: string;
        previews?: Preview[];
      } | null;
      if (job?.status === "done") {
        setPreviews(job.previews ?? []);
        setPending(false);
        return;
      }
      if (job?.status === "failed") {
        setError(job.error ?? "Предпросмотр не удался.");
        setPending(false);
        return;
      }
    }
    setError("Предпросмотр занимает слишком много времени.");
    setPending(false);
  }

  return (
    <main className="min-h-dvh bg-bg px-5 py-8 text-fg">
      <div className="mx-auto w-full max-w-2xl">
        <Link to="/" className="text-sm text-muted">
          Назад
        </Link>
        <h1 className="mt-3 text-[26px] font-semibold">Стиль фото</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-muted">
          Шаблон всех трёх кадров. Вместо {"{person}"} сервер подставляет описание человека:
          возраст, рост, телосложение, цвет и длину волос, глаза, внешность и одежду. Одна и та же
          фраза идёт во все фото. Лимит {STYLE_PROMPT_LIMIT} символов.
        </p>
        <textarea
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setError(null);
          }}
          maxLength={STYLE_PROMPT_LIMIT}
          rows={7}
          className="mt-5 w-full rounded-card border border-line-strong bg-surface p-4 text-[15px] leading-relaxed outline-none"
        />
        <p className="mt-2 text-right text-sm text-muted">
          {text.length}/{STYLE_PROMPT_LIMIT}
        </p>
        <section className="mt-6">
          <h2 className="text-lg font-semibold">Готовый промпт</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Пример для одной анкеты. Последняя строка про возраст и одежду добавляется сервером и из
            шаблона не убирается. На втором и третьем фото впереди неё стоит короткая фраза, что это
            тот же человек, что на первом кадре.
          </p>
          <p className="mt-4 text-sm font-semibold">Фото 1</p>
          <p className="mt-1 rounded-card bg-surface p-4 text-sm leading-relaxed">{sample.first}</p>
          <p className="mt-4 text-sm font-semibold">Фото 2 и 3</p>
          <p className="mt-1 rounded-card bg-surface p-4 text-sm leading-relaxed">
            {sample.second}
          </p>
        </section>
        {error ? (
          <p className="mt-3 text-sm text-accent" role="alert">
            {error}
          </p>
        ) : null}
        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => void save()}
            disabled={pending}
            className="h-11 rounded-control bg-accent px-5 text-[15px] font-semibold text-on-accent disabled:opacity-60"
          >
            Сохранить
          </button>
          <button
            type="button"
            onClick={() => void reset()}
            disabled={pending}
            className="h-11 rounded-control border border-line-strong bg-surface px-5 text-[15px] font-semibold disabled:opacity-60"
          >
            Сбросить к стандартному
          </button>
          <button
            type="button"
            onClick={() => void preview()}
            disabled={pending}
            className="h-11 rounded-control border border-line-strong bg-surface px-5 text-[15px] font-semibold disabled:opacity-60"
          >
            {pending ? "Готовим…" : "Предпросмотр"}
          </button>
        </div>
        {previews.length > 0 ? (
          <section className="mt-8 grid gap-4 sm:grid-cols-2">
            {previews.map((item) => (
              <figure key={item.id} className="overflow-hidden rounded-card bg-surface shadow-card">
                <img
                  src={`/api/media/previews/${item.id}`}
                  alt="Тестовый кадр стиля"
                  className="aspect-[3/4] w-full object-cover"
                />
                <figcaption className="p-4 text-sm leading-relaxed text-muted">
                  {item.prompt}
                </figcaption>
              </figure>
            ))}
          </section>
        ) : null}
        <h2 className="mt-10 text-lg font-semibold">Прошлые версии</h2>
        <ul className="mt-3 space-y-3">
          {versions.map((version) => (
            <li key={version.id} className="rounded-card bg-surface p-4 shadow-card">
              <p className="line-clamp-3 text-sm leading-relaxed">{version.text}</p>
              <div className="mt-3 flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-muted">
                  {version.isActive ? "Текущая" : version.isDefault ? "Стандартная" : "Архив"}
                </span>
                {version.isActive ? null : (
                  <button
                    type="button"
                    onClick={() => void activate(version.id)}
                    className="text-sm font-semibold text-accent"
                  >
                    Сделать текущей
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
