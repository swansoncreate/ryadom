import { createFileRoute } from "@tanstack/react-router";
import { eq } from "drizzle-orm";
import { withUserResponse } from "@/server/auth/guard";
import { getDb } from "@/db/client";
import { characterPhotos } from "@/db/schema";
import { AppError } from "@/server/errors";
import { readImage } from "@/server/media/store";

export const Route = createFileRoute("/api/media/photos/$id")({
  server: {
    handlers: {
      GET: ({ request }) => {
        const id = new URL(request.url).pathname.split("/").pop() ?? "";
        return withUserResponse(request, () => photoResponse(id));
      },
    },
  },
});

async function photoResponse(id: string): Promise<Response> {
  const [row] = await getDb()
    .select({ filePath: characterPhotos.filePath, status: characterPhotos.status })
    .from(characterPhotos)
    .where(eq(characterPhotos.id, id))
    .limit(1);
  if (!row?.filePath || row.status !== "ready")
    throw new AppError("Фото не найдено.", { status: 404 });
  const bytes = await readImage(row.filePath);
  return new Response(Buffer.from(bytes), {
    headers: { "content-type": "image/jpeg", "cache-control": "private, max-age=86400" },
  });
}
