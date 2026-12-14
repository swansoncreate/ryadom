import { createFileRoute } from "@tanstack/react-router";
import { handleSession } from "@/server/auth/login";

export const Route = createFileRoute("/api/auth/session")({
  server: {
    handlers: {
      GET: ({ request }) => handleSession(request),
    },
  },
});
