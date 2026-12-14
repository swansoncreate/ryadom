import { and, desc, eq, inArray, isNotNull } from "drizzle-orm";
import { getDb } from "../../db/client";
import { characterPhotos, characters, generationJobs } from "../../db/schema";
import { isFatalKind } from "../xai/errors";

const GENERATION_KINDS = ["batch", "profile", "photo"] as const;

/** Mark a character that never became ready as failed, and close its unfinished photos. */
export async function abandonCharacter(characterId: string) {
  await getDb()
    .update(characterPhotos)
    .set({ status: "failed" })
    .where(
      and(eq(characterPhotos.characterId, characterId), eq(characterPhotos.status, "pending")),
    );
  await getDb()
    .update(characters)
    .set({ status: "failed" })
    .where(and(eq(characters.id, characterId), eq(characters.status, "generating")));
}

/**
 * A credits, auth, or model failure will fail the same way for every queued profile.
 * Stop those jobs and do not leave their photos pending.
 */
export async function stopQueuedGeneration(message: string, kind: string) {
  const queued = await getDb()
    .select({ id: generationJobs.id, payload: generationJobs.payload })
    .from(generationJobs)
    .where(
      and(inArray(generationJobs.kind, [...GENERATION_KINDS]), eq(generationJobs.status, "queued")),
    );
  for (const job of queued) {
    await getDb()
      .update(generationJobs)
      .set({
        status: "failed",
        error: message.slice(0, 500),
        errorKind: kind,
        finishedAt: new Date(),
        lockedAt: null,
      })
      .where(eq(generationJobs.id, job.id));
    const characterId = characterIdFrom(job.payload);
    if (characterId) await abandonCharacter(characterId);
  }
}

/** The newest finished generation job, when it died for a reason that will not change by itself. */
export async function fatalBlocker(): Promise<string | null> {
  const [latest] = await getDb()
    .select({
      status: generationJobs.status,
      error: generationJobs.error,
      errorKind: generationJobs.errorKind,
    })
    .from(generationJobs)
    .where(
      and(
        inArray(generationJobs.kind, [...GENERATION_KINDS]),
        inArray(generationJobs.status, ["done", "failed"]),
        isNotNull(generationJobs.finishedAt),
      ),
    )
    .orderBy(desc(generationJobs.finishedAt))
    .limit(1);
  if (!latest || latest.status !== "failed" || !isFatalKind(latest.errorKind)) return null;
  return latest.error;
}

export async function generationActive(): Promise<boolean> {
  const [row] = await getDb()
    .select({ id: generationJobs.id })
    .from(generationJobs)
    .where(
      and(
        inArray(generationJobs.kind, [...GENERATION_KINDS]),
        inArray(generationJobs.status, ["queued", "running"]),
      ),
    )
    .limit(1);
  return Boolean(row);
}

function characterIdFrom(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const value = (payload as { characterId?: unknown }).characterId;
  return typeof value === "string" && value ? value : null;
}
