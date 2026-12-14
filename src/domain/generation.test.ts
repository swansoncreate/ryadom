import { describe, expect, it } from "vitest";
import { filterKey, normalizeFilters } from "./filters";
import {
  IDENTITY_LINE,
  SAMPLE_ATTRIBUTES,
  composePhotoPrompt,
  outfitFor,
  personDescription,
} from "./photo-prompt";
import { parseProfile } from "./profile-text";
import { SAFETY_SUFFIX, findBanned, withoutSafetySuffix } from "./safety";
import { appearanceHash, sampleAttributes } from "./sampler";
import { DEFAULT_STYLE_PROMPT } from "./style";

const attributes = {
  age: 27,
  heightCm: 172,
  bodyType: "slim" as const,
  hairColor: "dark_brown" as const,
  hairLength: "medium" as const,
  eyeColor: "green" as const,
  look: "slavic" as const,
  clothingStyle: "casual" as const,
  city: "saint_petersburg" as const,
};

describe("filters and sampling", () => {
  it("treats an empty selection and the full range as no filter", () => {
    const open = normalizeFilters({ age: { min: 18, max: 45 }, interests: [], city: [] });
    const empty = normalizeFilters({});
    expect(open).toEqual(empty);
    expect(filterKey(open)).toBe(filterKey(empty));
    expect(normalizeFilters({ age: { min: 30, max: 24 } })).toEqual({ age: { min: 24, max: 30 } });
  });

  it("keeps sampled age inside the filter and the legal range", () => {
    const filters = normalizeFilters({ age: { min: 24, max: 32 }, city: ["moscow"] });
    const first = sampleAttributes(filters, 7);
    expect(sampleAttributes(filters, 7)).toEqual(first);
    for (let seed = 1; seed <= 30; seed += 1) {
      const sample = sampleAttributes(filters, seed);
      expect(sample.age).toBeGreaterThanOrEqual(24);
      expect(sample.age).toBeLessThanOrEqual(32);
      expect(sample.city).toBe("moscow");
      expect(sample.age).toBeGreaterThanOrEqual(18);
      expect(sample.age).toBeLessThanOrEqual(45);
    }
    expect(appearanceHash({ ...first, age: 27 })).toBe(appearanceHash({ ...first, age: 29 }));
  });
});

describe("photo prompt", () => {
  const outfit = outfitFor(SAMPLE_ATTRIBUTES.clothingStyle, 1);
  const person = personDescription(SAMPLE_ATTRIBUTES, outfit);

  it("replaces {person} once and keeps the same text for every photo", () => {
    const first = composePhotoPrompt({
      style: `${DEFAULT_STYLE_PROMPT} ${SAFETY_SUFFIX}`,
      position: 1,
      attributes: SAMPLE_ATTRIBUTES,
      outfit,
    });
    const second = composePhotoPrompt({
      style: DEFAULT_STYLE_PROMPT,
      position: 2,
      attributes: SAMPLE_ATTRIBUTES,
      outfit,
    });
    const third = composePhotoPrompt({
      style: DEFAULT_STYLE_PROMPT,
      position: 3,
      attributes: SAMPLE_ATTRIBUTES,
      outfit,
    });
    expect(person).toBe(
      "a 23-year-old woman, about 183 cm tall, slim build, long brown hair, hazel eyes, appearance from the Caucasus region, wearing a denim jacket and wide trousers",
    );
    expect(first).toBe(
      `A vertical, candid, raw full body mirror selfie of ${person}, shot on a phone, natural light, grain and imperfections, not studio, not CGI. ${SAFETY_SUFFIX}`,
    );
    expect(first.endsWith(SAFETY_SUFFIX)).toBe(true);
    expect(first.split(SAFETY_SUFFIX)).toHaveLength(2);
    expect(first).not.toContain(IDENTITY_LINE);
    expect(first).not.toContain("Scene:");
    expect(first).not.toContain("Pose/framing:");
    expect(second).toBe(first.replace(` ${SAFETY_SUFFIX}`, ` ${IDENTITY_LINE} ${SAFETY_SUFFIX}`));
    expect(third).toBe(second);
  });

  it("follows an older style that has no {person} with the same description", () => {
    const legacy = "Candid smartphone photo, natural daylight, everyday city.";
    const first = composePhotoPrompt({
      style: legacy,
      position: 1,
      attributes: SAMPLE_ATTRIBUTES,
      outfit,
    });
    const second = composePhotoPrompt({
      style: legacy,
      position: 2,
      attributes,
      outfit: outfitFor(attributes.clothingStyle, 4),
    });
    expect(first.startsWith(`${legacy} ${person}`)).toBe(true);
    expect(first.endsWith(SAFETY_SUFFIX)).toBe(true);
    expect(first).not.toContain("{person}");
    expect(second).toContain(IDENTITY_LINE);
    expect(second).toContain("a 27-year-old woman");
    expect(second.endsWith(SAFETY_SUFFIX)).toBe(true);
  });
});

describe("profile text and safety", () => {
  it("rejects banned wording and keeps interests inside the catalog", () => {
    expect(findBanned("a sexy portrait")).toBeTruthy();
    expect(findBanned("любит кофе и кино")).toBeNull();
    expect(withoutSafetySuffix(`hello ${SAFETY_SUFFIX}`)).toBe("hello");
    const profile = parseProfile(
      JSON.stringify({
        name: "Мира",
        bio: "Любит тихое кино и разговоры за кофе после сеанса в городе.",
        job: "Редактор",
        interests: ["cinema", "not-real", "coffee", "vinyl", "books"],
        traits: ["calm", "curious", "nope"],
        persona: "Говорит коротко и тепло, спрашивает про фильмы и прогулки.",
        speech_style: "Короткие фразы, без канцелярита.",
        prompt_answers: [{ answer: "Плёнка и чай." }, { answer: "Про режиссёров." }],
      }),
      ["cycling"],
    );
    expect(profile.interests[0]).toBe("cycling");
    expect(profile.interests).not.toContain("not-real");
    expect(profile.traits).toEqual(["calm", "curious"]);
    expect(profile.promptAnswers[0]?.question).toBe("Идеальный вечер");
    expect(() =>
      parseProfile(
        JSON.stringify({
          name: "Мира",
          bio: "sexy text that should not be stored in the profile at all.",
          job: "Редактор",
          interests: ["cinema", "coffee", "vinyl"],
          traits: ["calm", "curious"],
          persona: "Говорит коротко и тепло, спрашивает про фильмы и прогулки.",
          speech_style: "Короткие фразы, без канцелярита.",
          prompt_answers: [{ answer: "Плёнка и чай." }, { answer: "Про режиссёров." }],
        }),
        [],
      ),
    ).toThrow(/недопустимое/);
  });
});
