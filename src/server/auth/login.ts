import { z } from "zod";
import { SINGLE_USER_ID } from "../../domain/user";
import { jsonError, readCookie } from "../http";
import { readAuthConfig, SESSION_COOKIE } from "./config";
import {
  clearedSessionCookie,
  passwordsMatch,
  sessionCookie,
  signSession,
  verifySession,
} from "./session";

const loginSchema = z.object({
  password: z.string().min(1),
});

export async function handleLogin(request: Request): Promise<Response> {
  const config = readAuthConfig();
  if (!config.ok) return jsonError(config.error, 503);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Некорректный запрос.", 400);
  }
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) return jsonError("Введите пароль.", 400);
  if (!passwordsMatch(parsed.data.password, config.password))
    return jsonError("Неверный пароль.", 401);

  const response = Response.json({ ok: true });
  response.headers.set(
    "set-cookie",
    sessionCookie(signSession(SINGLE_USER_ID, config.secret), config.secure),
  );
  return response;
}

export function handleLogout(): Response {
  const config = readAuthConfig();
  const secure = config.ok ? config.secure : false;
  const response = Response.json({ ok: true });
  response.headers.set("set-cookie", clearedSessionCookie(secure));
  return response;
}

export function handleSession(request: Request): Response {
  const config = readAuthConfig();
  if (!config.ok) return jsonError(config.error, 503);
  const session = verifySession(
    readCookie(request.headers.get("cookie"), SESSION_COOKIE),
    config.secret,
  );
  if (!session) return jsonError("Нужно войти.", 401);
  return Response.json({ userId: session.uid });
}
