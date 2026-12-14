import { Link } from "@tanstack/react-router";

export function MatchScreen({
  name,
  photoUrl,
  matchId,
  onContinue,
}: {
  name: string;
  photoUrl?: string;
  matchId: string;
  onContinue: () => void;
}) {
  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-surface px-6 py-6">
      <button
        type="button"
        aria-label="Закрыть"
        onClick={onContinue}
        className="ml-auto flex h-11 w-11 items-center justify-center text-2xl"
      >
        ×
      </button>
      <div className="flex flex-1 flex-col items-center justify-center">
        <div className="relative h-48 w-64">
          <div className="absolute left-0 top-6 flex h-40 w-32 items-center justify-center rounded-card border border-line bg-fill text-4xl font-semibold text-muted">
            И
          </div>
          <div className="absolute right-0 top-0 h-44 w-36 overflow-hidden rounded-card border-4 border-surface shadow-card">
            {photoUrl ? (
              <img src={photoUrl} alt={name} className="h-full w-full object-cover" />
            ) : (
              <div className="h-full w-full bg-fill" />
            )}
          </div>
          <div className="absolute bottom-2 left-1/2 flex h-12 w-12 -translate-x-1/2 items-center justify-center rounded-full bg-accent text-on-accent">
            ♥
          </div>
        </div>
        <h2 className="mt-8 text-[30px] font-semibold">Это мэтч</h2>
        <p className="mt-2 text-center text-[15px] text-muted">
          Вы и {name} понравились друг другу
        </p>
      </div>
      <Link
        to="/messages/$matchId"
        params={{ matchId }}
        className="flex h-12 items-center justify-center rounded-control bg-accent text-[15px] font-semibold text-on-accent"
      >
        Написать
      </Link>
      <button type="button" onClick={onContinue} className="mt-3 h-12 text-[15px] text-muted">
        Продолжить
      </button>
    </div>
  );
}
