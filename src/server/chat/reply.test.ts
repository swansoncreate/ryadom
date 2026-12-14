import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { closeDb, getDb } from "../../db/client";
import { characters, matches, messages } from "../../db/schema";
import { SINGLE_USER_ID } from "../../domain/user";
import { setXaiClientForTests, type XaiClient } from "../xai/client";
import { enqueueFirstMessage, registerChatHandler, sendUserMessage } from "./reply";
import { pumpJobs } from "../jobs/worker";

const describeDb = process.env.DATABASE_URL ? describe : describe.skip;

describeDb("chat", () => {
  afterAll(async () => {
    setXaiClientForTests(null);
    await closeDb();
  });

  it("stores the character's first message and a reply", async () => {
    registerChatHandler();
    const client: XaiClient = {
      async complete() {
        return "Давай поговорим про кино.";
      },
      async generateImage() {
        throw new Error("нет");
      },
      async editImage() {
        throw new Error("нет");
      },
    };
    setXaiClientForTests(client);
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
        city: "saint_petersburg",
        name: "Мира",
        persona: "Любит кино.",
        speechStyle: "Коротко.",
        appearanceHash: `chat-${Date.now()}`,
        seed: 9,
      })
      .returning({ id: characters.id });
    const [match] = await getDb()
      .insert(matches)
      .values({ userId: SINGLE_USER_ID, characterId: character!.id })
      .returning({ id: matches.id });
    await enqueueFirstMessage(match!.id);
    for (let step = 0; step < 6; step += 1) {
      await pumpJobs();
      const soFar = await getDb().select().from(messages).where(eq(messages.matchId, match!.id));
      if (soFar.some((row) => row.role === "character")) break;
    }
    await sendUserMessage(match!.id, "Пересмотрел «Зеркало».");
    for (let step = 0; step < 6; step += 1) {
      await pumpJobs();
      const soFar = await getDb().select().from(messages).where(eq(messages.matchId, match!.id));
      if (soFar.filter((row) => row.role === "character").length >= 2) break;
    }
    const rows = await getDb()
      .select()
      .from(messages)
      .where(eq(messages.matchId, match!.id))
      .orderBy(messages.createdAt);
    expect(rows.map((row) => row.role)).toEqual(["character", "user", "character"]);
    expect(rows[0]?.body).toContain("кино");
    expect(rows[2]?.body).toContain("кино");
    await getDb().delete(characters).where(eq(characters.id, character!.id));
  });
});
