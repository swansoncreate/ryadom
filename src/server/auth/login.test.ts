import { afterEach, describe, expect, it } from "vitest";
import { SINGLE_USER_ID } from "../../domain/user";
import { readCookie } from "../http";
import { SESSION_COOKIE } from "./config";
import { handleLogin, handleLogout, handleSession } from "./login";
import { verifySession } from "./session";

const SECRET = "test-session-secret-value";
const PASSWORD = "local-password";

const original = {
  APP_PASSWORD: process.env.APP_PASSWORD,
  SESSION_SECRET: process.env.SESSION_SECRET,
  COOKIE_SECURE: process.env.COOKIE_SECURE,
};

afterEach(() => {
  restore("APP_PASSWORD", original.APP_PASSWORD);
  restore("SESSION_SECRET", original.SESSION_SECRET);
  restore("COOKIE_SECURE", original.COOKIE_SECURE);
});

function restore(key: string, value: string | undefined) {
  if (value === undefined) delete process.env[key];
  else process.env[key] = value;
}

function configure() {
  process.env.APP_PASSWORD = PASSWORD;
  process.env.SESSION_SECRET = SECRET;
  delete process.env.COOKIE_SECURE;
}

describe("login", () => {
  it("explains a missing password or a short session secret", async () => {
    delete process.env.APP_PASSWORD;
    process.env.SESSION_SECRET = SECRET;
    const missingPassword = await handleLogin(jsonRequest({ password: "x" }));
    expect(missingPassword.status).toBe(503);
    await expect(missingPassword.json()).resolves.toMatchObject({
      error: expect.stringContaining("APP_PASSWORD"),
    });

    process.env.APP_PASSWORD = PASSWORD;
    process.env.SESSION_SECRET = "short";
    const shortSecret = await handleLogin(jsonRequest({ password: PASSWORD }));
    expect(shortSecret.status).toBe(503);
    await expect(shortSecret.json()).resolves.toMatchObject({
      error: expect.stringContaining("SESSION_SECRET"),
    });
  });

  it("rejects a wrong password and sets a signed cookie for the right one", async () => {
    configure();
    const wrong = await handleLogin(jsonRequest({ password: "nope" }));
    expect(wrong.status).toBe(401);

    const right = await handleLogin(jsonRequest({ password: PASSWORD }));
    expect(right.status).toBe(200);
    const token = readCookie(right.headers.get("set-cookie"), SESSION_COOKIE);
    expect(verifySession(token, SECRET)).toEqual({ uid: SINGLE_USER_ID });
    expect(right.headers.get("set-cookie")).not.toContain("Secure");

    const session = handleSession(
      new Request("http://localhost/api/auth/session", {
        headers: { cookie: `${SESSION_COOKIE}=${token}` },
      }),
    );
    expect(session.status).toBe(200);
    await expect(session.json()).resolves.toEqual({ userId: SINGLE_USER_ID });
  });

  it("clears the cookie on logout", () => {
    configure();
    process.env.COOKIE_SECURE = "1";
    const response = handleLogout();
    expect(response.headers.get("set-cookie")).toContain("Max-Age=0");
    expect(response.headers.get("set-cookie")).toContain("Secure");
  });
});

function jsonRequest(body: unknown) {
  return new Request("http://localhost/api/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}
