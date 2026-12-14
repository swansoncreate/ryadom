import { createFileRoute } from "@tanstack/react-router";
import { withUser } from "@/server/auth/guard";
import { activateStyle } from "@/server/style/style";

export const Route = createFileRoute("/api/style/activate")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = (await request.json().catch(() => null)) as { id?: unknown } | null;
        const id = typeof body?.id === "string" ? body.id : "";
        return withUser(request, () => activateStyle(id));
      },
    },
  },
});
