import { useEffect, useRef, useState } from "react";
import type { DeckCard } from "@/server/deck/deck";
import type { DeckFilters } from "@/domain/filters";
import { FiltersSheet } from "./filters-sheet";
import { MatchScreen } from "./match-screen";

type DeckState = {
  cards: DeckCard[];
  total: number;
  filters: DeckFilters;
  generating: boolean;
  error: string | null;
};

export function Deck({ initial }: { initial: DeckState }) {
  const [state, setState] = useState(initial);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const cards = state.cards;
  const [index, setIndex] = useState(0);
  const [photo, setPhoto] = useState(0);
  const [photoBroken, setPhotoBroken] = useState(false);
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [leaving, setLeaving] = useState<null | "pass" | "like">(null);
  const [error, setError] = useState<string | null>(null);
  const [match, setMatch] = useState<{ id: string; name: string; photoUrl?: string } | null>(null);
  const [origin, setOrigin] = useState<number | null>(null);
  const card = cards[index];
  const [reduceMotion] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );

  const swipeRef = useRef(swipe);
  useEffect(() => {
    swipeRef.current = swipe;
  });
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "ArrowLeft") void swipeRef.current("pass");
      if (event.key === "ArrowRight") void swipeRef.current("like");
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  async function refresh() {
    const response = await fetch("/api/deck");
    if (!response.ok) return;
    const body = (await response.json()) as DeckState;
    setState(body);
    setIndex(0);
    setPhoto(0);
    setPhotoBroken(false);
    setFiltersOpen(false);
  }

  async function swipe(direction: "pass" | "like") {
    if (!card || leaving) return;
    setLeaving(direction);
    setError(null);
    const response = await fetch("/api/swipes", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ characterId: card.id, direction }),
    });
    const body = (await response.json().catch(() => null)) as {
      error?: string;
      matched?: boolean;
      matchId?: string;
    } | null;
    if (!response.ok) {
      setLeaving(null);
      setDragX(0);
      setError(body?.error ?? "Не удалось сохранить свайп.");
      return;
    }
    if (body?.matched && body.matchId) {
      setLeaving(null);
      setDragX(0);
      setMatch({ id: body.matchId, name: card.name, photoUrl: card.photos[0]?.url });
      return;
    }
    window.setTimeout(() => {
      setIndex((value) => value + 1);
      setPhoto(0);
      setPhotoBroken(false);
      setDragX(0);
      setLeaving(null);
    }, 220);
  }

  useEffect(() => {
    if (card || (state.error && !state.generating)) return;
    const timer = window.setInterval(() => {
      void fetch("/api/deck")
        .then((response) => response.json())
        .then((body: DeckState) => {
          setState(body);
          setIndex(0);
        })
        .catch(() => undefined);
    }, 3000);
    return () => window.clearInterval(timer);
  }, [card, state.error, state.generating]);

  if (!card) {
    return (
      <div className="mx-auto flex min-h-[70dvh] w-full max-w-md flex-col px-4 pt-4">
        <DeckHeader onOpenFilters={() => setFiltersOpen(true)} />
        <div className="flex flex-1 flex-col items-center justify-center px-4 text-center">
          <p className="text-lg font-semibold">
            {state.error ? "Не получилось подобрать анкеты" : "Подбираем анкеты…"}
          </p>
          <p className="mt-2 text-sm text-muted">
            {state.error ?? "Новые анкеты появятся, когда генерация их подготовит."}
          </p>
          {state.error ? (
            <button
              type="button"
              className="mt-5 h-11 rounded-control bg-accent px-5 text-sm font-semibold text-on-accent"
              onClick={() => {
                void fetch("/api/filters", {
                  method: "POST",
                  headers: { "content-type": "application/json" },
                  body: JSON.stringify({ filters: state.filters }),
                })
                  .then(() => fetch("/api/deck"))
                  .then((response) => response.json())
                  .then((body: DeckState) => setState(body));
              }}
            >
              Повторить
            </button>
          ) : null}
        </div>
        {filtersOpen ? (
          <FiltersSheet
            initial={state.filters}
            onClose={() => setFiltersOpen(false)}
            onApplied={() => void refresh()}
          />
        ) : null}
      </div>
    );
  }

  const offset = leaving === "like" ? 520 : leaving === "pass" ? -520 : dragX;
  const rotate = Math.max(-6, Math.min(6, offset / 28));

  return (
    <div className="mx-auto flex w-full max-w-md flex-col px-4 pt-4">
      <DeckHeader onOpenFilters={() => setFiltersOpen(true)} />
      <article
        className="touch-none overflow-hidden rounded-card bg-surface shadow-card"
        style={{
          transform: reduceMotion ? undefined : `translateX(${offset}px) rotate(${rotate}deg)`,
          transition: reduceMotion || dragging ? "none" : "transform 220ms ease",
        }}
        onPointerDown={(event) => {
          setDragging(true);
          setOrigin(event.clientX);
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          if (origin === null) return;
          setDragX(event.clientX - origin);
        }}
        onPointerUp={(event) => {
          const moved = origin === null ? 0 : event.clientX - origin;
          setDragging(false);
          setOrigin(null);
          if (moved > 90) void swipe("like");
          else if (moved < -90) void swipe("pass");
          else if (Math.abs(moved) < 8 && card.photos.length > 1) {
            setPhoto((value) => (value + 1) % card.photos.length);
            setPhotoBroken(false);
          } else setDragX(0);
        }}
      >
        <div className="relative">
          {card.photos[photo] && !photoBroken ? (
            <img
              src={card.photos[photo].url}
              alt={`${card.name}, фото ${photo + 1}`}
              className="aspect-[3/4] w-full object-cover"
              onError={() => setPhotoBroken(true)}
            />
          ) : (
            <div className="aspect-[3/4] w-full bg-fill" />
          )}
          <div className="absolute inset-x-3 top-3 flex gap-1">
            {card.photos.map((item, itemIndex) => (
              <span
                key={item.id}
                className={`h-0.5 flex-1 rounded-full ${itemIndex === photo ? "bg-white" : "bg-white/45"}`}
              />
            ))}
          </div>
          {dragX > 24 ? (
            <span className="absolute left-4 top-8 rounded-control border-2 border-accent px-2 py-1 text-sm font-semibold text-accent">
              НРАВИТСЯ
            </span>
          ) : null}
        </div>
        <div className="p-4">
          <div className="flex items-center gap-2">
            <h2 className="text-2xl font-semibold">
              {card.name}, {card.age}
            </h2>
            <span className="rounded-full bg-fill px-1.5 py-0.5 text-[11px] font-semibold uppercase text-muted">
              ии
            </span>
          </div>
          <p className="mt-1 text-[15px] text-muted">
            {card.city}
            {card.job ? ` · ${card.job}` : ""}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {card.interests.map((interest) => (
              <span
                key={interest.code}
                className={`rounded-full px-3 py-1 text-sm ${interest.shared ? "bg-accent-tint text-accent-tint-fg" : "bg-fill"}`}
              >
                {interest.label}
              </span>
            ))}
          </div>
        </div>
      </article>
      {error ? (
        <p className="mt-3 text-center text-sm text-accent" role="alert">
          {error}
        </p>
      ) : null}
      <div className="mt-5 flex items-center justify-center gap-6">
        <button
          type="button"
          aria-label="Пропустить"
          onClick={() => void swipe("pass")}
          className="flex h-16 w-16 items-center justify-center rounded-full border border-line-strong bg-surface text-2xl text-muted"
        >
          ×
        </button>
        <button
          type="button"
          aria-label="Нравится"
          onClick={() => void swipe("like")}
          className="flex h-16 w-16 items-center justify-center rounded-full bg-accent text-on-accent"
        >
          <HeartIcon />
        </button>
      </div>
      {filtersOpen ? (
        <FiltersSheet
          initial={state.filters}
          onClose={() => setFiltersOpen(false)}
          onApplied={() => void refresh()}
        />
      ) : null}
      {match ? (
        <MatchScreen
          name={match.name}
          photoUrl={match.photoUrl}
          matchId={match.id}
          onContinue={() => {
            setMatch(null);
            setIndex((value) => value + 1);
            setPhoto(0);
            setPhotoBroken(false);
          }}
        />
      ) : null}
    </div>
  );
}

function DeckHeader({ onOpenFilters }: { onOpenFilters: () => void }) {
  return (
    <header className="mb-3 flex items-center justify-between">
      <h1 className="text-[26px] font-semibold">Рядом</h1>
      <button
        type="button"
        aria-label="Фильтры"
        onClick={onOpenFilters}
        className="flex h-11 w-11 items-center justify-center rounded-full text-fg"
      >
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          aria-hidden="true"
        >
          <path d="M4 6h16M7 12h10M10 18h4" />
        </svg>
      </button>
    </header>
  );
}

function HeartIcon() {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 20s-7-4.4-7-9a4 4 0 0 1 7-2 4 4 0 0 1 7 2c0 4.6-7 9-7 9Z" />
    </svg>
  );
}
