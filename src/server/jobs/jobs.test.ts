import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { closeDb, getDb } from "../../db/client";
import { generationJobs } from "../../db/schema";
import { AppError } from "../errors";
import { enqueueJob, readJob } from "./store";
import { clearJobHandlers, pumpJobs, registerJobHandler } from "./worker";

const databaseUrl = process.env.DATABASE_URL;
const describeDb = databaseUrl ? describe : describe.skip;

describeDb("jobs", () => {
  afterAll(async () => {
    clearJobHandlers();
    await closeDb();
  });

  it("runs a queued job, retries a retryable failure, and does not duplicate an active batch", async () => {
    const seen: string[] = [];
    registerJobHandler("profile", async (job) => {
      seen.push(job.id);
      const payload = job.payload as { fail?: boolean };
      if (payload.fail) throw new AppError("временный сбой", { retryable: true, kind: "server" });
    });

    const queued = await enqueueJob({ kind: "profile", payload: { fail: false }, maxAttempts: 2 });
    if (!("id" in queued)) throw new Error("expected an id");
    await pumpJobs();
    expect(seen).toEqual([queued.id]);
    expect((await readJob(queued.id))?.status).toBe("done");

    const flaky = await enqueueJob({ kind: "profile", payload: { fail: true }, maxAttempts: 2 });
    if (!("id" in flaky)) throw new Error("expected an id");
    await pumpJobs();
    const afterFirst = await readJob(flaky.id);
    expect(afterFirst?.status).toBe("queued");
    expect(afterFirst?.attempts).toBe(1);
    expect(afterFirst?.error).toContain("временный сбой");

    await getDb()
      .update(generationJobs)
      .set({ runAfter: new Date() })
      .where(eq(generationJobs.id, flaky.id));
    await pumpJobs();
    expect((await readJob(flaky.id))?.status).toBe("failed");

    const key = `batch-${Date.now()}`;
    const first = await enqueueJob({ kind: "batch", filterKey: key, payload: { count: 1 } });
    const second = await enqueueJob({ kind: "batch", filterKey: key, payload: { count: 1 } });
    expect("id" in first).toBe(true);
    expect(second).toEqual({ duplicate: true });
    if ("id" in first) await getDb().delete(generationJobs).where(eq(generationJobs.id, first.id));
  });

  it("resumes a job left running by a restart and fails one that spent its attempts", async () => {
    registerJobHandler("photo", async () => undefined);
    const [stale] = await getDb()
      .insert(generationJobs)
      .values({
        kind: "photo",
        status: "running",
        attempts: 1,
        maxAttempts: 2,
        lockedAt: new Date(Date.now() - 10 * 60 * 1000),
        payload: {},
      })
      .returning();
    await pumpJobs();
    expect((await readJob(stale!.id))?.status).toBe("done");

    const [spent] = await getDb()
      .insert(generationJobs)
      .values({
        kind: "photo",
        status: "running",
        attempts: 2,
        maxAttempts: 2,
        lockedAt: new Date(Date.now() - 10 * 60 * 1000),
        payload: {},
      })
      .returning();
    await pumpJobs();
    expect((await readJob(spent!.id))?.status).toBe("failed");
  });
});
