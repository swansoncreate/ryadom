import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { closeDb, getDb } from "../../db/client";
import { characters, matches } from "../../db/schema";
import { recordSwipe } from "../deck/deck";
import { setXaiClientForTests, type XaiClient } from "../xai/client";

const describeDb = process.env.DATABASE_URL ? describe : describe.skip;

function client(like: boolean): XaiClient {
  return {
    async complete() {
      return JSON.stringify({ like });
    },
    async generateImage() {
      throw new Error("картинки в этом тесте нет");
    },
    async editImage() {
      throw new Error("картинки в этом тесте нет");
    },
  };
}

describeDb("like decision", () => {
  afterAll(async () => {
    setXaiClientForTests(null);
    await closeDb();
  });

  it("creates a match only when the character likes back", async () => {
    const [character] = await getDb()
      .insert(characters)
      .values({
        status: "ready",
        age: 29,
        heightCm: 170,
        bodyType: "slim",
        hairColor: "brown",
        hairLength: "medium",
        eyeColor: "green",
        look: "slavic",
        clothingStyle: "casual",
        city: "moscow",
        name: "Нина",
        interests: ["cinema", "coffee"],
        persona: "Любит кино и спокойные разговоры.",
        appearanceHash: `like-${Date.now()}`,
        seed: 4,
      })
      .returning({ id: characters.id });

    setXaiClientForTests(client(false));
    const passed = await recordSwipe({ characterId: character!.id, direction: "like" });
    expect(passed.matched).toBe(false);

    await getDb().delete(characters).where(eq(characters.id, character!.id));
    const [second] = await getDb()
      .insert(characters)
      .values({
        status: "ready",
        age: 31,
        heightCm: 168,
        bodyType: "average",
        hairColor: "black",
        hairLength: "long",
        eyeColor: "brown",
        look: "european",
        clothingStyle: "classic",
        city: "sochi",
        name: "Ася",
        interests: ["books"],
        persona: "Любит книги.",
        appearanceHash: `like-yes-${Date.now()}`,
        seed: 5,
      })
      .returning({ id: characters.id });
    setXaiClientForTests(client(true));
    const mutual = await recordSwipe({ characterId: second!.id, direction: "like" });
    expect(mutual.matched).toBe(true);
    const rows = await getDb().select().from(matches).where(eq(matches.characterId, second!.id));
    expect(rows).toHaveLength(1);
    await getDb().delete(characters).where(eq(characters.id, second!.id));
  });
});
