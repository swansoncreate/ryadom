import { and, eq, lte } from "drizzle-orm";
import { getDb } from "../../db/client";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { generationJobs } from "../../db/schema";
import type { JobKind } from "../../domain/attributes";
import { AppError, isAppError } from "../errors";

export type JobRecord = {
  id: string;
  kind: string;
  filterKey: string | null;
  payload: unknown;
  attempts: number;
  maxAttempts: number;
};

const STALE_MS = 4 * 60 * 1000;

type Database = PostgresJsDatabase;

export async function enqueueJob(
  input: {
    kind: JobKind;
    payload?: unknown;
    filterKey?: string | null;
    maxAttempts?: number;
    runAfter?: Date;
  },
  db: Pick<Database, "insert"> = getDb(),
): Promise<{ id: string } | { duplicate: true }> {
  try {
    const [row] = await db
      .insert(generationJobs)
      .values({
        kind: input.kind,
        payload: input.payload ?? {},
        filterKey: input.filterKey ?? null,
        maxAttempts: input.maxAttempts ?? 3,
        runAfter: input.runAfter ?? new Date(),
      })
      .returning({ id: generationJobs.id });
    if (!row) throw new AppError("Не удалось поставить задание в очередь.", { status: 500 });
    return { id: row.id };
  } catch (error) {
    if (isUniqueViolation(error)) return { duplicate: true };
    throw error;
  }
}

export async function claimNextJob(busy: ReadonlySet<string>): Promise<JobRecord | null> {
  return getDb().transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(generationJobs)
      .where(and(eq(generationJobs.status, "queued"), lte(generationJobs.runAfter, new Date())))
      .orderBy(generationJobs.createdAt)
      .limit(1)
      .for("update", { skipLocked: true });
    if (!row || busy.has(row.id)) return null;
    const [claimed] = await tx
      .update(generationJobs)
      .set({ status: "running", lockedAt: new Date(), attempts: row.attempts + 1 })
      .where(eq(generationJobs.id, row.id))
      .returning();
    if (!claimed) return null;
    return toRecord(claimed);
  });
}

/** A restart left these running. Requeue them, or fail them once the attempt budget is spent. */
export async function recoverStaleJobs(busy: ReadonlySet<string>): Promise<void> {
  const cutoff = new Date(Date.now() - STALE_MS);
  const stale = await getDb()
    .select()
    .from(generationJobs)
    .where(and(eq(generationJobs.status, "running"), lte(generationJobs.lockedAt, cutoff)));
  for (const job of stale) {
    if (busy.has(job.id)) continue;
    if (job.attempts >= job.maxAttempts) {
      await getDb()
        .update(generationJobs)
        .set({
          status: "failed",
          error: job.error || "Задание прервалось и исчерпало попытки.",
          finishedAt: new Date(),
          lockedAt: null,
        })
        .where(eq(generationJobs.id, job.id));
    } else {
      await getDb()
        .update(generationJobs)
        .set({ status: "queued", lockedAt: null, runAfter: new Date() })
        .where(eq(generationJobs.id, job.id));
    }
  }
}

export async function finishJob(id: string): Promise<void> {
  await getDb()
    .update(generationJobs)
    .set({ status: "done", error: null, finishedAt: new Date(), lockedAt: null })
    .where(eq(generationJobs.id, id));
}

export async function failJob(job: JobRecord, error: unknown): Promise<void> {
  const message =
    (error instanceof Error ? error.message : String(error)).slice(0, 500) || "Задание упало.";
  const retryable = isAppError(error) ? error.retryable : true;
  if (retryable && job.attempts < job.maxAttempts) {
    const delayMs = Math.min(30_000, 1000 * 2 ** job.attempts);
    await getDb()
      .update(generationJobs)
      .set({
        status: "queued",
        error: message,
        lockedAt: null,
        runAfter: new Date(Date.now() + delayMs),
      })
      .where(eq(generationJobs.id, job.id));
    return;
  }
  const errorKind = isAppError(error) ? error.kind : null;
  await getDb()
    .update(generationJobs)
    .set({
      status: "failed",
      error: message,
      errorKind,
      finishedAt: new Date(),
      lockedAt: null,
    })
    .where(eq(generationJobs.id, job.id));
}

export async function readJob(id: string) {
  const [row] = await getDb()
    .select()
    .from(generationJobs)
    .where(eq(generationJobs.id, id))
    .limit(1);
  return row ?? null;
}

function toRecord(row: typeof generationJobs.$inferSelect): JobRecord {
  return {
    id: row.id,
    kind: row.kind,
    filterKey: row.filterKey,
    payload: row.payload,
    attempts: row.attempts,
    maxAttempts: row.maxAttempts,
  };
}

function isUniqueViolation(error: unknown): boolean {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "23505"
  ) {
    return true;
  }
  return (
    typeof error === "object" &&
    error !== null &&
    "cause" in error &&
    isUniqueViolation((error as { cause?: unknown }).cause)
  );
}
