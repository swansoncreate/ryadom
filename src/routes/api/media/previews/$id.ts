import { createFileRoute } from "@tanstack/react-router";
import { withUserResponse } from "@/server/auth/guard";
import { previewResponse } from "@/server/generation/view";

export const Route = createFileRoute("/api/media/previews/$id")({
  server: {
    handlers: {
      GET: ({ request }) => {
        const id = new URL(request.url).pathname.split("/").pop() ?? "";
        return withUserResponse(request, () => previewResponse(id));
      },
    },
  },
});
