import { createFileRoute } from "@tanstack/react-router";
import { withUser } from "@/server/auth/guard";
import { readProfile, saveProfile } from "@/server/profile/profile";

export const Route = createFileRoute("/api/profile")({
  server: {
    handlers: {
      GET: ({ request }) => withUser(request, () => readProfile()),
      POST: async ({ request }) => {
        const body = (await request.json().catch(() => null)) as {
          displayName?: unknown;
          bio?: unknown;
          city?: unknown;
          interests?: unknown;
        } | null;
        return withUser(request, () => saveProfile(body ?? {}));
      },
    },
  },
});
