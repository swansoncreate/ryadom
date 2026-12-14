import { isAppError } from "../errors";
import { AppError } from "../errors";
import { jsonError, readCookie } from "../http";
import { readAuthConfig, SESSION_COOKIE } from "./config";
import { verifySession } from "./session";

export function requireUser(request: Request): { userId: string } {
  const config = readAuthConfig();
  if (!config.ok) throw new AppError(config.error, { status: 503, kind: "config" });
  const session = verifySession(
    readCookie(request.headers.get("cookie"), SESSION_COOKIE),
    config.secret,
  );
  if (!session) throw new AppError("Нужно войти.", { status: 401 });
  return { userId: session.uid };
}

export function toErrorResponse(error: unknown): Response {
  if (isAppError(error)) return jsonError(error.message, error.status);
  console.error(error);
  return jsonError("Что-то пошло не так.", 500);
}

export async function withUser(request: Request, run: () => Promise<unknown>): Promise<Response> {
  try {
    requireUser(request);
    return Response.json(await run());
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function withUserResponse(
  request: Request,
  run: () => Promise<Response>,
): Promise<Response> {
  try {
    requireUser(request);
    return await run();
  } catch (error) {
    return toErrorResponse(error);
  }
}
