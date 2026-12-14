import {
  BODY_TYPES,
  CITIES,
  CLOTHING_STYLES,
  EYE_COLORS,
  HAIR_COLORS,
  HAIR_LENGTHS,
  HEIGHT_MAX,
  HEIGHT_MIN,
  LOOKS,
  type AttributeOption,
  type BodyType,
  type CityCode,
  type ClothingStyle,
  type EyeColor,
  type HairColor,
  type HairLength,
  type Look,
} from "./attributes";
import type { DeckFilters } from "./filters";

export type SampledAttributes = {
  age: number;
  heightCm: number;
  bodyType: BodyType;
  hairColor: HairColor;
  hairLength: HairLength;
  eyeColor: EyeColor;
  look: Look;
  clothingStyle: ClothingStyle;
  city: CityCode;
};

export function appearanceHash(attributes: SampledAttributes): string {
  const ageBucket = Math.floor(attributes.age / 3) * 3;
  const heightBucket = Math.floor(attributes.heightCm / 5) * 5;
  return [
    ageBucket,
    heightBucket,
    attributes.bodyType,
    attributes.hairColor,
    attributes.hairLength,
    attributes.eyeColor,
    attributes.look,
  ].join("|");
}

export function sampleAttributes(filters: DeckFilters, seed: number): SampledAttributes {
  const random = mulberry32(seed);
  const age = filters.age ?? { min: 18, max: 45 };
  const height = filters.heightCm ?? { min: HEIGHT_MIN, max: HEIGHT_MAX };
  return {
    age: integer(random, age.min, age.max),
    heightCm: integer(random, height.min, height.max),
    bodyType: pick(random, BODY_TYPES, filters.bodyType) as BodyType,
    hairColor: pick(random, HAIR_COLORS, filters.hairColor) as HairColor,
    hairLength: pick(random, HAIR_LENGTHS, filters.hairLength) as HairLength,
    eyeColor: pick(random, EYE_COLORS, filters.eyeColor) as EyeColor,
    look: pick(random, LOOKS, filters.look) as Look,
    clothingStyle: pick(random, CLOTHING_STYLES, filters.clothingStyle) as ClothingStyle,
    city: pick(random, CITIES, filters.city) as CityCode,
  };
}

/** Next seeds until the appearance bucket is new, or the last sample if every try collides. */
export function sampleUnique(
  filters: DeckFilters,
  seed: number,
  taken: ReadonlySet<string>,
  tries = 12,
): SampledAttributes {
  let chosen = sampleAttributes(filters, seed);
  for (let offset = 0; offset < tries && taken.has(appearanceHash(chosen)); offset += 1) {
    chosen = sampleAttributes(filters, seed + offset + 1);
  }
  return chosen;
}

function pick(
  random: () => number,
  options: readonly AttributeOption[],
  selected?: string[],
): string {
  const pool = selected?.length
    ? options.filter((option) => selected.includes(option.code))
    : options;
  const source = pool.length > 0 ? pool : options;
  if (selected?.length) return source[Math.floor(random() * source.length)]!.code;
  const total = source.reduce((sum, option) => sum + option.weight, 0);
  let cursor = random() * total;
  for (const option of source) {
    cursor -= option.weight;
    if (cursor <= 0) return option.code;
  }
  return source[source.length - 1]!.code;
}

function integer(random: () => number, min: number, max: number): number {
  return min + Math.floor(random() * (max - min + 1));
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}
