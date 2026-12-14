import { createFileRoute } from "@tanstack/react-router";
import { withUser } from "@/server/auth/guard";
import { jobView } from "@/server/generation/view";

export const Route = createFileRoute("/api/jobs/$id")({
  server: {
    handlers: {
      GET: ({ request }) => {
        const id = new URL(request.url).pathname.split("/").pop() ?? "";
        return withUser(request, () => jobView(id));
      },
    },
  },
});
