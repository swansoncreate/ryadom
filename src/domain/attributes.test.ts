import { describe, expect, it } from "vitest";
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
  TRAITS,
} from "./attributes";
import { DEFAULT_STYLE_PROMPT, STYLE_PROMPT_LIMIT, personPlaceholderCount } from "./style";

const catalogs = [
  BODY_TYPES,
  HAIR_COLORS,
  HAIR_LENGTHS,
  EYE_COLORS,
  LOOKS,
  CLOTHING_STYLES,
  CITIES,
  INTERESTS,
  TRAITS,
];

describe("attribute catalog", () => {
  it("uses unique codes and non-empty Russian labels", () => {
    for (const catalog of catalogs) {
      const codes = catalog.map((item) => item.code);
      expect(new Set(codes).size).toBe(codes.length);
      for (const item of catalog) {
        expect(item.code).toMatch(/^[a-z0-9_]+$/);
        expect(item.label.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it("keeps age and the default style inside the database limits", () => {
    expect(AGE_MIN).toBe(18);
    expect(AGE_MAX).toBe(45);
    expect(HEIGHT_MIN).toBeLessThan(HEIGHT_MAX);
    expect(DEFAULT_STYLE_PROMPT.length).toBeGreaterThan(0);
    expect(DEFAULT_STYLE_PROMPT.length).toBeLessThanOrEqual(STYLE_PROMPT_LIMIT);
    expect(personPlaceholderCount(DEFAULT_STYLE_PROMPT)).toBe(1);
  });
});
