import { createHash } from "node:crypto";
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
  codesOf,
} from "./attributes";

export type Range = { min: number; max: number };

export type DeckFilters = {
  age?: Range;
  heightCm?: Range;
  bodyType?: string[];
  hairColor?: string[];
  hairLength?: string[];
  eyeColor?: string[];
  look?: string[];
  clothingStyle?: string[];
  city?: string[];
  interests?: string[];
};

const LISTS = {
  bodyType: codesOf(BODY_TYPES),
  hairColor: codesOf(HAIR_COLORS),
  hairLength: codesOf(HAIR_LENGTHS),
  eyeColor: codesOf(EYE_COLORS),
  look: codesOf(LOOKS),
  clothingStyle: codesOf(CLOTHING_STYLES),
  city: codesOf(CITIES),
  interests: codesOf(INTERESTS),
} as const;

type ListKey = keyof typeof LISTS;

/** Empty, full, and out-of-range filters collapse to the same canonical object. */
export function normalizeFilters(input: unknown): DeckFilters {
  const source = input && typeof input === "object" ? (input as Record<string, unknown>) : {};
  const filters: DeckFilters = {};
  const age = range(source.age, AGE_MIN, AGE_MAX);
  if (age && (age.min !== AGE_MIN || age.max !== AGE_MAX)) filters.age = age;
  const height = range(source.heightCm, HEIGHT_MIN, HEIGHT_MAX);
  if (height && (height.min !== HEIGHT_MIN || height.max !== HEIGHT_MAX)) filters.heightCm = height;
  for (const key of Object.keys(LISTS) as ListKey[]) {
    const picked = codes(source[key], LISTS[key]);
    if (picked && picked.length > 0 && picked.length < LISTS[key].length) filters[key] = picked;
  }
  return filters;
}

export function filterKey(filters: DeckFilters): string {
  return createHash("sha256").update(JSON.stringify(filters)).digest("hex").slice(0, 16);
}

function range(value: unknown, low: number, high: number): Range | undefined {
  if (!value || typeof value !== "object") return undefined;
  const record = value as Record<string, unknown>;
  const min = clamp(record.min, low, high);
  const max = clamp(record.max, low, high);
  if (min === undefined || max === undefined) return undefined;
  return min <= max ? { min, max } : { min: max, max: min };
}

function clamp(value: unknown, low: number, high: number): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value)) return undefined;
  return Math.min(high, Math.max(low, Math.round(value)));
}

function codes(value: unknown, allowed: readonly string[]): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const permitted = new Set(allowed);
  const picked = [
    ...new Set(
      value.filter((item): item is string => typeof item === "string" && permitted.has(item)),
    ),
  ];
  picked.sort();
  return picked;
}
