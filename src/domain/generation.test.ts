import { describe, expect, it } from "vitest";
import { filterKey, normalizeFilters } from "./filters";
import { composePhotoPrompt } from "./photo-prompt";
import { parseProfile } from "./profile-text";
import { SAFETY_SUFFIX, findBanned, withoutSafetySuffix } from "./safety";
import { appearanceHash, sampleAttributes } from "./sampler";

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
  it("puts the style first, the safety line once at the end, and the face line only on later photos", () => {
    const style = `Candid smartphone photo. ${SAFETY_SUFFIX}`;
    const first = composePhotoPrompt({
      style,
      position: 1,
      attributes,
      outfit: "casual, cream knit sweater and blue jeans",
      scene: "a cozy city cafe by the window, afternoon",
      pose: "waist-up portrait, relaxed natural smile, looking at the camera",
    });
    expect(first.startsWith("Candid smartphone photo.")).toBe(true);
    expect(first.endsWith(SAFETY_SUFFIX)).toBe(true);
    expect(first.split(SAFETY_SUFFIX)).toHaveLength(2);
    expect(first).toContain("A 27-year-old woman.");
    expect(first).not.toContain("keep the same face");

    const second = composePhotoPrompt({
      style,
      position: 2,
      attributes,
      outfit: "casual, cream knit sweater and blue jeans",
      scene: "a city sidewalk",
      pose: "full-length framing",
    });
    expect(second).toContain("keep the same face, skin tone and hair.");
    expect(second.split(SAFETY_SUFFIX)).toHaveLength(2);
  });

  it("drops the scene before the style or the safety line when the prompt is too long", () => {
    const style = "Soft daylight. ".repeat(40).trim();
    const scene = "UNIQUE_SCENE ".repeat(200);
    const prompt = composePhotoPrompt({
      style,
      position: 1,
      attributes,
      outfit: "casual, cream knit sweater and blue jeans",
      scene,
      pose: "waist-up portrait",
    });
    expect(prompt.startsWith("Soft daylight.")).toBe(true);
    expect(prompt.endsWith(SAFETY_SUFFIX)).toBe(true);
    expect(prompt).not.toContain("UNIQUE_SCENE");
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
