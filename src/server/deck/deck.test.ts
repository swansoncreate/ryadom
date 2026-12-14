import { eq } from "drizzle-orm";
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
});
