import { createFileRoute } from "@tanstack/react-router";
import { handleLogout } from "@/server/auth/login";

export const Route = createFileRoute("/api/auth/logout")({
  server: {
    handlers: {
      POST: () => handleLogout(),
    },
  },
});
