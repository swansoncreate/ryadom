import { createFileRoute } from "@tanstack/react-router";
import { withUser } from "@/server/auth/guard";
import { resetStyle } from "@/server/style/style";

export const Route = createFileRoute("/api/style/reset")({
  server: {
    handlers: {
      POST: ({ request }) => withUser(request, () => resetStyle()),
    },
  },
});
