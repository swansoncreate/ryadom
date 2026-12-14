import { redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { getCookie } from "@tanstack/react-start/server";
import { readAuthConfig, SESSION_COOKIE } from "../auth/config";
import { verifySession } from "../auth/session";
import { readProfile } from "./profile";

export const loadProfilePage = createServerFn({ method: "GET" }).handler(async () => {
  const config = readAuthConfig();
  const session = config.ok ? verifySession(getCookie(SESSION_COOKIE), config.secret) : null;
  if (!session) throw redirect({ to: "/login" });
  return readProfile(session.uid);
});
