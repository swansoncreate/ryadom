import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { closeDb, getDb } from "../../db/client";
import { characters } from "../../db/schema";
import { loadDeck, recordSwipe } from "./deck";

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
});
