import { redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { getCookie } from "@tanstack/react-start/server";
import { readAuthConfig, SESSION_COOKIE } from "../auth/config";
import { verifySession } from "../auth/session";
import { chatView } from "./reply";

export const loadChatPage = createServerFn({ method: "GET" })
  .validator((matchId: unknown) => {
    if (typeof matchId !== "string" || !matchId) throw new Error("Нет диалога.");
    return matchId;
  })
  .handler(async ({ data }) => {
    const config = readAuthConfig();
    const session = config.ok ? verifySession(getCookie(SESSION_COOKIE), config.secret) : null;
    if (!session) throw redirect({ to: "/login" });
    return chatView(data, session.uid);
  });
