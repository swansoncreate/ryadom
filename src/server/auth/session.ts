import { createHmac, timingSafeEqual } from "node:crypto";
import { SINGLE_USER_ID } from "../../domain/user";
import { SESSION_COOKIE, SESSION_MAX_AGE_SECONDS } from "./config";

const VERSION = "v1";

type SessionPayload = { uid: string; exp: number };

export function passwordsMatch(input: string, expected: string): boolean {
  const left = Buffer.from(input);
  const right = Buffer.from(expected);
  if (left.length !== right.length) {
    timingSafeEqual(left, left);
    return false;
  }
  return timingSafeEqual(left, right);
}

export function signSession(uid: string, secret: string, now = Date.now()): string {
  const payload = Buffer.from(
    JSON.stringify({ uid, exp: now + SESSION_MAX_AGE_SECONDS * 1000 } satisfies SessionPayload),
    "utf8",
  ).toString("base64url");
  const signature = createHmac("sha256", secret)
    .update(`${VERSION}.${payload}`)
    .digest("base64url");
  return `${VERSION}.${payload}.${signature}`;
}

export function verifySession(
  token: string | undefined,
  secret: string,
  now = Date.now(),
): { uid: string } | null {
  if (!token || !secret) return null;
  const [version, payload, signature, extra] = token.split(".");
  if (version !== VERSION || !payload || !signature || extra !== undefined) return null;

  const expected = createHmac("sha256", secret).update(`${VERSION}.${payload}`).digest("base64url");
  const actualBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (
    actualBuffer.length !== expectedBuffer.length ||
    !timingSafeEqual(actualBuffer, expectedBuffer)
  )
    return null;

  let parsed: SessionPayload;
  try {
    parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as SessionPayload;
  } catch {
    return null;
  }
  if (parsed.uid !== SINGLE_USER_ID || typeof parsed.exp !== "number" || parsed.exp <= now)
    return null;
  return { uid: parsed.uid };
}

export function sessionCookie(token: string, secure: boolean): string {
  const parts = [
    `${SESSION_COOKIE}=${token}`,
    "HttpOnly",
    "Path=/",
    "SameSite=Lax",
    `Max-Age=${SESSION_MAX_AGE_SECONDS}`,
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

export function clearedSessionCookie(secure: boolean): string {
  const parts = [`${SESSION_COOKIE}=`, "HttpOnly", "Path=/", "SameSite=Lax", "Max-Age=0"];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}
