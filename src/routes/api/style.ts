import { createFileRoute } from "@tanstack/react-router";
import { withUser } from "@/server/auth/guard";
import { listStyles, saveStyle } from "@/server/style/style";

export const Route = createFileRoute("/api/style")({
  server: {
    handlers: {
      GET: ({ request }) => withUser(request, () => listStyles()),
      POST: async ({ request }) => {
        const body = (await request.json().catch(() => null)) as { text?: unknown } | null;
        return withUser(request, () => saveStyle(body?.text));
      },
    },
  },
});
