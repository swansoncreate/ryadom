import { eq, inArray } from "drizzle-orm";
import { getDb } from "../../db/client";
import { stylePreviews } from "../../db/schema";
import { AppError } from "../errors";
import { readJob } from "../jobs/store";
import { readImage } from "../media/store";

export async function jobView(id: string) {
  const job = await readJob(id);
  if (!job) throw new AppError("Задание не найдено.", { status: 404 });
  const payload =
    job.payload && typeof job.payload === "object" ? (job.payload as Record<string, unknown>) : {};
  const ids = Array.isArray(payload.previewIds)
    ? payload.previewIds.filter((item): item is string => typeof item === "string")
    : [];
  const rows = ids.length
    ? await getDb()
        .select({
          id: stylePreviews.id,
          prompt: stylePreviews.prompt,
          status: stylePreviews.status,
        })
        .from(stylePreviews)
        .where(inArray(stylePreviews.id, ids))
    : [];
  return {
    id: job.id,
    status: job.status,
    error: job.error,
    previews: rows.map((row) => ({
      id: row.id,
      prompt: row.prompt,
      status: row.status,
    })),
  };
}

export async function previewResponse(id: string): Promise<Response> {
  const [row] = await getDb()
    .select({ filePath: stylePreviews.filePath, status: stylePreviews.status })
    .from(stylePreviews)
    .where(eq(stylePreviews.id, id))
    .limit(1);
  if (!row?.filePath || row.status !== "ready")
    throw new AppError("Фото ещё не готово.", { status: 404 });
  const bytes = await readImage(row.filePath);
  return new Response(Buffer.from(bytes), {
    headers: { "content-type": "image/jpeg", "cache-control": "private, max-age=3600" },
  });
}
