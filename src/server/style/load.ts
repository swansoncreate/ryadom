import { redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { getCookie } from "@tanstack/react-start/server";
import { readAuthConfig, SESSION_COOKIE } from "../auth/config";
import { verifySession } from "../auth/session";
import { DEFAULT_STYLE_PROMPT } from "../../domain/style";
import { samplePhotoPrompts } from "../../domain/photo-prompt";
import { listStyles } from "./style";

export const loadStylePage = createServerFn({ method: "GET" }).handler(async () => {
  const config = readAuthConfig();
  const session = config.ok ? verifySession(getCookie(SESSION_COOKIE), config.secret) : null;
  if (!session) throw redirect({ to: "/login" });
  const styles = await listStyles();
  return { ...styles, sample: samplePhotoPrompts(styles.active?.text ?? DEFAULT_STYLE_PROMPT) };
});

export const sampleStylePrompt = createServerFn({ method: "POST" })
  .validator((text: unknown) => (typeof text === "string" ? text : ""))
  .handler(async ({ data }) => {
    const config = readAuthConfig();
    const session = config.ok ? verifySession(getCookie(SESSION_COOKIE), config.secret) : null;
    if (!session) throw redirect({ to: "/login" });
    return samplePhotoPrompts(data);
  });
