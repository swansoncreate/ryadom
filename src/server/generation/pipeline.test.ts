import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { closeDb, getDb } from "../../db/client";
import { migrateAndSeed } from "../../db/migrate";
import { characterPhotos, characters } from "../../db/schema";
import { SAFETY_SUFFIX } from "../../domain/safety";
import { validateStyleText } from "../style/style";
import { setXaiClientForTests, type XaiClient } from "../xai/client";
import { registerGenerationHandlers } from "./handlers";
import { enqueueJob } from "../jobs/store";
import { pumpJobs } from "../jobs/worker";

const databaseUrl = process.env.DATABASE_URL;
const describeDb = databaseUrl ? describe : describe.skip;
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

describeDb("generation", () => {
  afterAll(async () => {
    setXaiClientForTests(null);
    await closeDb();
  });

  it("builds a ready profile with three safe photos and does not put a preview into the deck", async () => {
    process.env.DATA_DIR = mkdtempSync(path.join(tmpdir(), "ryadom-"));
    await migrateAndSeed(databaseUrl!);
    registerGenerationHandlers();
    const client: XaiClient = {
      async complete() {
        return JSON.stringify({
          name: "Мира",
          bio: "Любит тихое кино и разговоры за кофе после сеанса в городе.",
          job: "Редактор в издательстве",
          interests: ["cinema", "coffee", "vinyl"],
          traits: ["calm", "warm"],
          persona: "Говорит коротко и тепло, спрашивает про фильмы и прогулки.",
          speech_style: "Короткие фразы, без канцелярита.",
          prompt_answers: [{ answer: "Плёнка и чай." }, { answer: "Про режиссёров." }],
        });
      },
      async generateImage() {
        return { bytes: png, mediaType: "image/png" };
      },
      async editImage({ reference }) {
        expect(reference.byteLength).toBeGreaterThan(0);
        return { bytes: png, mediaType: "image/jpeg" };
      },
    };
    setXaiClientForTests(client);

    const key = `gen-${Date.now()}`;
    const queued = await enqueueJob({
      kind: "batch",
      filterKey: key,
      payload: { count: 1 },
      maxAttempts: 1,
    });
    if (!("id" in queued)) throw new Error("batch was not queued");
    let character: typeof characters.$inferSelect | undefined;
    for (let step = 0; step < 80; step += 1) {
      await pumpJobs();
      const [row] = await getDb()
        .select()
        .from(characters)
        .where(eq(characters.filterKey, key))
        .limit(1);
      character = row;
      if (!character) continue;
      const photos = await getDb()
        .select()
        .from(characterPhotos)
        .where(eq(characterPhotos.characterId, character.id));
      if (character.status === "failed") break;
      if (
        character.status === "ready" &&
        photos.length === 3 &&
        photos.every((photo) => photo.status === "ready")
      )
        break;
    }
    expect(character?.status).toBe("ready");
    expect(character?.age).toBeGreaterThanOrEqual(18);
    expect(character?.age).toBeLessThanOrEqual(45);
    const photos = await getDb()
      .select()
      .from(characterPhotos)
      .where(eq(characterPhotos.characterId, character!.id));
    expect(photos).toHaveLength(3);
    expect(photos.every((photo) => photo.status === "ready")).toBe(true);
    for (const photo of photos) {
      expect(photo.prompt.endsWith(SAFETY_SUFFIX)).toBe(true);
      expect(photo.prompt.split(SAFETY_SUFFIX)).toHaveLength(2);
    }
    const identity = "Same person as the reference image: keep the face, skin tone and hair.";
    const first = photos.find((photo) => photo.position === 1);
    const second = photos.find((photo) => photo.position === 2);
    const third = photos.find((photo) => photo.position === 3);
    expect(first?.prompt).not.toContain(identity);
    expect(second?.prompt).toContain(identity);
    expect(third?.prompt).toBe(second?.prompt);
    expect(second?.prompt.replace(` ${identity}`, "")).toBe(first?.prompt);

    const before = await getDb()
      .select({ id: characters.id })
      .from(characters)
      .where(eq(characters.filterKey, key));
    const preview = await enqueueJob({
      kind: "preview",
      payload: { text: "Candid smartphone photo of {person}, natural daylight, realistic skin." },
      maxAttempts: 1,
    });
    if (!("id" in preview)) throw new Error("preview was not queued");
    await pumpJobs();
    const after = await getDb()
      .select({ id: characters.id })
      .from(characters)
      .where(eq(characters.filterKey, key));
    expect(after).toHaveLength(before.length);
    await getDb().delete(characters).where(eq(characters.filterKey, key));
  });
});

describe("style validation", () => {
  it("rejects a style that is too long or contains a banned word", () => {
    expect(() => validateStyleText("a sexy studio portrait of {person}")).toThrow(/недопустимое/);
    expect(() => validateStyleText(`${"x".repeat(801)} {person}`)).toThrow(/800/);
    expect(() => validateStyleText("Candid daylight.")).toThrow(/\{person\}/);
    expect(() => validateStyleText("A photo of {person} and {person}.")).toThrow(/ровно один/);
    expect(validateStyleText("  Candid daylight of {person}.  ")).toBe(
      "Candid daylight of {person}.",
    );
  });
});
