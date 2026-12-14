import { useEffect, useState } from "react";
import {
  AGE_MAX,
  AGE_MIN,
  BODY_TYPES,
  CITIES,
  CLOTHING_STYLES,
  EYE_COLORS,
  HAIR_COLORS,
  HAIR_LENGTHS,
  HEIGHT_MAX,
  HEIGHT_MIN,
  INTERESTS,
  LOOKS,
} from "@/domain/attributes";
import type { DeckFilters } from "@/domain/filters";

const GROUPS = [
  { key: "city", label: "Город", options: CITIES },
  { key: "interests", label: "Интересы", options: INTERESTS },
  { key: "bodyType", label: "Телосложение", options: BODY_TYPES },
  { key: "hairColor", label: "Цвет волос", options: HAIR_COLORS },
  { key: "hairLength", label: "Длина волос", options: HAIR_LENGTHS },
  { key: "eyeColor", label: "Глаза", options: EYE_COLORS },
  { key: "look", label: "Внешность", options: LOOKS },
  { key: "clothingStyle", label: "Одежда", options: CLOTHING_STYLES },
] as const;

type GroupKey = (typeof GROUPS)[number]["key"];

export function FiltersSheet({
  initial,
  onClose,
  onApplied,
}: {
  initial: DeckFilters;
  onClose: () => void;
  onApplied: () => void;
}) {
  const [age, setAge] = useState({
    min: initial.age?.min ?? AGE_MIN,
    max: initial.age?.max ?? AGE_MAX,
  });
  const [height, setHeight] = useState({
    min: initial.heightCm?.min ?? HEIGHT_MIN,
    max: initial.heightCm?.max ?? HEIGHT_MAX,
  });
  const [selected, setSelected] = useState<Record<GroupKey, string[]>>({
    city: initial.city ?? [],
    interests: initial.interests ?? [],
    bodyType: initial.bodyType ?? [],
    hairColor: initial.hairColor ?? [],
    hairLength: initial.hairLength ?? [],
    eyeColor: initial.eyeColor ?? [],
    look: initial.look ?? [],
    clothingStyle: initial.clothingStyle ?? [],
  });
  const [total, setTotal] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetch("/api/filters", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ filters: { age, heightCm: height, ...selected } }),
      })
        .then((response) => response.json())
        .then((body: { total?: number }) => {
          if (typeof body.total === "number") setTotal(body.total);
        })
        .catch(() => undefined);
    }, 200);
    return () => window.clearTimeout(timer);
  }, [age, height, selected]);

  function draft(): DeckFilters {
    return {
      age,
      heightCm: height,
      ...selected,
    };
  }

  async function save() {
    setError(null);
    const response = await fetch("/api/filters", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ filters: draft() }),
    });
    const body = (await response.json().catch(() => null)) as {
      total?: number;
      error?: string;
    } | null;
    if (!response.ok) {
      setError(body?.error ?? "Не удалось сохранить фильтры.");
      return;
    }
    setTotal(body?.total ?? 0);
    onApplied();
  }

  function toggle(key: GroupKey, code: string) {
    setSelected((current) => {
      const list = current[key];
      return {
        ...current,
        [key]: list.includes(code) ? list.filter((item) => item !== code) : [...list, code],
      };
    });
  }

  return (
    <div
      className="fixed inset-0 z-30 flex items-end justify-center bg-fg/30 md:items-center"
      role="presentation"
    >
      <button
        type="button"
        aria-label="Закрыть фильтры"
        className="absolute inset-0"
        onClick={onClose}
      />
      <section className="relative max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-t-sheet bg-surface p-5 md:rounded-card">
        <h2 className="text-lg font-semibold">Фильтры</h2>
        <RangeField label="Возраст" min={AGE_MIN} max={AGE_MAX} value={age} onChange={setAge} />
        <RangeField
          label="Рост, см"
          min={HEIGHT_MIN}
          max={HEIGHT_MAX}
          value={height}
          onChange={setHeight}
        />
        {GROUPS.map((group) => (
          <fieldset key={group.key} className="mt-5">
            <legend className="text-sm font-semibold">{group.label}</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {group.options.map((option) => {
                const on = selected[group.key].includes(option.code);
                return (
                  <button
                    key={option.code}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggle(group.key, option.code)}
                    className={`rounded-full px-3 py-1.5 text-sm ${on ? "bg-fg text-surface" : "bg-fill text-fg"}`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </fieldset>
        ))}
        {error ? <p className="mt-4 text-sm text-accent">{error}</p> : null}
        <button
          type="button"
          onClick={() => void save()}
          className="mt-6 h-12 w-full rounded-control bg-accent text-[15px] font-semibold text-on-accent"
        >
          {total === null ? "Показать анкеты" : `Показать ${total} ${profilesLabel(total)}`}
        </button>
      </section>
    </div>
  );
}

function profilesLabel(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return "анкету";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "анкеты";
  return "анкет";
}

function RangeField({
  label,
  min,
  max,
  value,
  onChange,
}: {
  label: string;
  min: number;
  max: number;
  value: { min: number; max: number };
  onChange: (value: { min: number; max: number }) => void;
}) {
  return (
    <fieldset className="mt-5">
      <legend className="text-sm font-semibold">
        {label}: {value.min}–{value.max}
      </legend>
      <div className="mt-2 grid grid-cols-2 gap-3">
        <label className="text-xs text-muted">
          от
          <input
            type="range"
            min={min}
            max={max}
            value={value.min}
            onChange={(event) =>
              onChange({
                min: Number(event.target.value),
                max: Math.max(value.max, Number(event.target.value)),
              })
            }
            className="mt-1 w-full"
          />
        </label>
        <label className="text-xs text-muted">
          до
          <input
            type="range"
            min={min}
            max={max}
            value={value.max}
            onChange={(event) =>
              onChange({
                min: Math.min(value.min, Number(event.target.value)),
                max: Number(event.target.value),
              })
            }
            className="mt-1 w-full"
          />
        </label>
      </div>
    </fieldset>
  );
}
