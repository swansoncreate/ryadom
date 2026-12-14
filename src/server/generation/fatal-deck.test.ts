import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { closeDb, getDb } from "../../db/client";
import { characterPhotos, characters, generationJobs } from "../../db/schema";
import { deckState, retryDeck } from "../deck/deck";
import { enqueueJob } from "../jobs/store";
import { pumpJobs } from "../jobs/worker";
import { upstreamError } from "../xai/errors";
import { setXaiClientForTests, type XaiClient } from "../xai/client";
import { registerGenerationHandlers } from "./handlers";

const describeDb = process.env.DATABASE_URL ? describe : describe.skip;

const NO_CREDITS = {
  code: "permission-denied",
  error: "Your team has used all available credits or reached its monthly spending limit",
};

describeDb("fatal upstream generation", () => {
  afterAll(async () => {
    setXaiClientForTests(null);
    await closeDb();
  });

  it("stops new batches, returns the credit error, and does not leave photos pending", async () => {
    registerGenerationHandlers();
    const client: XaiClient = {
      async complete() {
        throw upstreamError("чат", 403, NO_CREDITS);
      },
      async generateImage() {
        throw upstreamError("Imagine", 403, NO_CREDITS);
      },
      async editImage() {
        throw upstreamError("Imagine", 403, NO_CREDITS);
      },
    };
    setXaiClientForTests(client);

    const key = `fatal-${Date.now()}`;
    const queued = await enqueueJob({
      kind: "batch",
      filterKey: key,
      payload: { count: 2, filters: {} },
      maxAttempts: 1,
    });
    if (!("id" in queued)) throw new Error("batch was not queued");

    for (let step = 0; step < 8; step += 1) await pumpJobs();

    const created = await getDb().select().from(characters).where(eq(characters.filterKey, key));
    expect(created).toHaveLength(2);
    expect(created.every((row) => row.status === "failed")).toBe(true);
    const photos = await getDb().select().from(characterPhotos);
    const ours = photos.filter((photo) => created.some((row) => row.id === photo.characterId));
    expect(ours).toHaveLength(6);
    expect(ours.every((photo) => photo.status === "failed")).toBe(true);

    await getDb().delete(characters).where(eq(characters.status, "ready"));

    const batchesBefore = await getDb()
      .select({ id: generationJobs.id })
      .from(generationJobs)
      .where(eq(generationJobs.kind, "batch"));
    const state = await deckState();
    expect(state.generating).toBe(false);
    expect(state.error).toMatch(/кредит/);
    const batchesAfter = await getDb()
      .select({ id: generationJobs.id })
      .from(generationJobs)
      .where(eq(generationJobs.kind, "batch"));
    expect(batchesAfter).toHaveLength(batchesBefore.length);

    const retried = await retryDeck();
    expect(retried.generating).toBe(true);
    expect(retried.error).toBeNull();

    await getDb().delete(characters).where(eq(characters.filterKey, key));
    await getDb().delete(generationJobs).where(eq(generationJobs.kind, "batch"));
    await getDb().delete(generationJobs).where(eq(generationJobs.kind, "profile"));
  });
});
