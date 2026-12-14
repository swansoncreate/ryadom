import { eq, inArray } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { closeDb, getDb } from "../../db/client";
import { characters } from "../../db/schema";
import { generationJobs } from "../../db/schema";
import { deckState, loadDeck, recordSwipe, saveFilters } from "./deck";

const describeDb = process.env.DATABASE_URL ? describe : describe.skip;

describeDb("deck", () => {
  afterAll(async () => {
    await closeDb();
  });

  it("shows a ready profile once and hides it after a swipe", async () => {
    const [character] = await getDb()
      .insert(characters)
      .values({
        status: "ready",
        age: 27,
        heightCm: 170,
        bodyType: "slim",
        hairColor: "brown",
        hairLength: "medium",
        eyeColor: "brown",
        look: "slavic",
        clothingStyle: "casual",
        city: "moscow",
        name: "Тест",
        job: "Редактор",
        interests: ["cinema"],
        appearanceHash: `deck-${Date.now()}`,
        seed: 3,
      })
      .returning({ id: characters.id });
    const before = await loadDeck();
    expect(before.some((card) => card.id === character!.id)).toBe(true);
    expect(before.find((card) => card.id === character!.id)?.city).toBe("Москва");
    await recordSwipe({ characterId: character!.id, direction: "pass" });
    await recordSwipe({ characterId: character!.id, direction: "pass" });
    const after = await loadDeck();
    expect(after.some((card) => card.id === character!.id)).toBe(false);
    await getDb().delete(characters).where(eq(characters.id, character!.id));
  });

  it("applies an age filter and queues a batch when the deck is short", async () => {
    const [young] = await getDb()
      .insert(characters)
      .values({
        status: "ready",
        age: 22,
        heightCm: 168,
        bodyType: "average",
        hairColor: "brown",
        hairLength: "long",
        eyeColor: "blue",
        look: "european",
        clothingStyle: "minimal",
        city: "kazan",
        name: "Юная",
        interests: ["books"],
        appearanceHash: `young-${Date.now()}`,
        seed: 11,
      })
      .returning({ id: characters.id });
    await saveFilters({ age: { min: 40, max: 45 } });
    const hidden = await loadDeck();
    expect(hidden.some((card) => card.id === young!.id)).toBe(false);
    const state = await deckState();
    expect(state.total).toBe(0);
    expect(state.generating).toBe(true);
    const jobs = await getDb()
      .select()
      .from(generationJobs)
      .where(eq(generationJobs.kind, "batch"));
    expect(jobs.some((job) => job.status === "queued" || job.status === "running")).toBe(true);
    await saveFilters({});
    await getDb().delete(characters).where(eq(characters.id, young!.id));
    await getDb().delete(generationJobs).where(eq(generationJobs.kind, "batch"));
  });

  it("counts and lists characters for single-value and multi-value filters", async () => {
    const stamp = Date.now();
    const [match, other] = await getDb()
      .insert(characters)
      .values([
        {
          status: "ready",
          age: 20,
          heightCm: 175,
          bodyType: "slim",
          hairColor: "brown",
          hairLength: "long",
          eyeColor: "brown",
          look: "caucasian_region",
          clothingStyle: "casual",
          city: "moscow",
          name: "Фильтр",
          interests: ["cinema", "books"],
          appearanceHash: `filters-match-${stamp}`,
          seed: 21,
        },
        {
          status: "ready",
          age: 21,
          heightCm: 176,
          bodyType: "athletic",
          hairColor: "blonde",
          hairLength: "short",
          eyeColor: "blue",
          look: "slavic",
          clothingStyle: "sporty",
          city: "kazan",
          name: "Мимо",
          interests: ["yoga"],
          appearanceHash: `filters-other-${stamp}`,
          seed: 22,
        },
      ])
      .returning({ id: characters.id });
    const ids = [match!.id, other!.id];
    try {
      const multi = await saveFilters({
        age: { min: 18, max: 23 },
        heightCm: { min: 170, max: 185 },
        bodyType: ["slim", "average"],
        hairColor: ["brown", "black"],
        hairLength: ["long"],
        look: ["caucasian_region", "european"],
        interests: ["cinema", "cooking"],
      });
      expect(multi.total).toBeGreaterThanOrEqual(1);
      const listed = await loadDeck();
      expect(listed.some((card) => card.id === match!.id)).toBe(true);
      expect(listed.some((card) => card.id === other!.id)).toBe(false);
      expect(
        listed.find((card) => card.id === match!.id)?.interests.some((item) => item.shared),
      ).toBe(true);

      const single = await saveFilters({
        bodyType: ["slim"],
        hairColor: ["brown"],
        hairLength: ["long"],
        look: ["caucasian_region"],
        interests: ["books"],
      });
      expect(single.total).toBeGreaterThanOrEqual(1);
      const listedOnce = await loadDeck();
      expect(listedOnce.some((card) => card.id === match!.id)).toBe(true);
      expect(listedOnce.some((card) => card.id === other!.id)).toBe(false);
    } finally {
      await saveFilters({});
      await getDb().delete(characters).where(inArray(characters.id, ids));
      await getDb().delete(generationJobs).where(eq(generationJobs.kind, "batch"));
    }
  });
});
