import { createFileRoute } from "@tanstack/react-router";
import { handleLogin } from "@/server/auth/login";

export const Route = createFileRoute("/api/auth/login")({
  server: {
    handlers: {
      POST: ({ request }) => handleLogin(request),
    },
  },
});
