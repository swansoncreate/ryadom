import { createFileRoute } from "@tanstack/react-router";
import { withUser } from "@/server/auth/guard";
import { chatView, sendUserMessage } from "@/server/chat/reply";

export const Route = createFileRoute("/api/matches/$matchId/messages")({
  server: {
    handlers: {
      GET: ({ request }) => {
        const matchId = matchIdFrom(request);
        return withUser(request, () => chatView(matchId));
      },
      POST: async ({ request }) => {
        const matchId = matchIdFrom(request);
        const body = (await request.json().catch(() => null)) as { text?: unknown } | null;
        const text = typeof body?.text === "string" ? body.text : "";
        return withUser(request, () => sendUserMessage(matchId, text));
      },
    },
  },
});

function matchIdFrom(request: Request): string {
  const parts = new URL(request.url).pathname.split("/");
  return parts[parts.indexOf("matches") + 1] ?? "";
}
