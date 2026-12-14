import { createFileRoute } from "@tanstack/react-router";
import { withUser } from "@/server/auth/guard";
import { enqueueJob } from "@/server/jobs/store";
import { validateStyleText } from "@/server/style/style";
import { AppError } from "@/server/errors";

export const Route = createFileRoute("/api/style/preview")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = (await request.json().catch(() => null)) as { text?: unknown } | null;
        return withUser(request, async () => {
          const text = validateStyleText(body?.text);
          const queued = await enqueueJob({ kind: "preview", payload: { text }, maxAttempts: 2 });
          if (!("id" in queued))
            throw new AppError("Не удалось поставить предпросмотр в очередь.", { status: 500 });
          return { jobId: queued.id };
        });
      },
    },
  },
});
