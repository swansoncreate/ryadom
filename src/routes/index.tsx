import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  component: HomePage,
});

function HomePage() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-bg px-5 py-10 text-fg">
      <section className="w-full max-w-md rounded-card bg-surface p-8 shadow-card">
        <p className="text-sm font-semibold text-accent">Симулятор знакомств</p>
        <h1 className="mt-2 text-[26px] font-semibold leading-tight">Рядом</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-muted">
          Спокойное место для знакомств с персонажами. Приложение ещё собирается.
        </p>
      </section>
    </main>
  );
}
