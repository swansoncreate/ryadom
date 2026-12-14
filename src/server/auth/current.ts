import { createServerFn } from "@tanstack/react-start";
import { getCookie } from "@tanstack/react-start/server";
import { readAuthConfig, SESSION_COOKIE } from "./config";
import { verifySession } from "./session";

export type CurrentSession =
  | { kind: "user"; userId: string }
  | { kind: "anonymous" }
  | { kind: "unconfigured"; error: string };

export const readSession = createServerFn({ method: "GET" }).handler(
  async (): Promise<CurrentSession> => {
    const config = readAuthConfig();
    if (!config.ok) return { kind: "unconfigured", error: config.error };
    const session = verifySession(getCookie(SESSION_COOKIE), config.secret);
    if (!session) return { kind: "anonymous" };
    return { kind: "user", userId: session.uid };
  },
);
