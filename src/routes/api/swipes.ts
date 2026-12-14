import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { withUser } from "@/server/auth/guard";
import { recordSwipe } from "@/server/deck/deck";
import { AppError } from "@/server/errors";

const bodySchema = z.object({
  characterId: z.string().uuid(),
  direction: z.enum(["pass", "like"]),
});

export const Route = createFileRoute("/api/swipes")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = await request.json().catch(() => null);
        const parsed = bodySchema.safeParse(body);
        return withUser(request, () => {
          if (!parsed.success) throw new AppError("Некорректный свайп.", { status: 400 });
          return recordSwipe(parsed.data);
        });
      },
    },
  },
});
