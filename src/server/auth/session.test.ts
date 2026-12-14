import { describe, expect, it } from "vitest";
import { SINGLE_USER_ID } from "../../domain/user";
import { passwordsMatch, signSession, verifySession } from "./session";

const SECRET = "test-session-secret-value";

describe("session cookie", () => {
  it("round-trips a signed session", () => {
    const token = signSession(SINGLE_USER_ID, SECRET, 1_000);
    expect(verifySession(token, SECRET, 1_000)).toEqual({ uid: SINGLE_USER_ID });
  });

  it("rejects a tampered payload", () => {
    const token = signSession(SINGLE_USER_ID, SECRET, 1_000);
    const [version, payload, signature] = token.split(".");
    const flipped = payload!.slice(0, -1) + (payload!.endsWith("A") ? "B" : "A");
    expect(verifySession(`${version}.${flipped}.${signature}`, SECRET, 1_000)).toBeNull();
  });

  it("rejects another secret and an expired token", () => {
    const token = signSession(SINGLE_USER_ID, SECRET, 1_000);
    expect(verifySession(token, "another-session-secret", 1_000)).toBeNull();
    expect(verifySession(token, SECRET, Number.MAX_SAFE_INTEGER)).toBeNull();
  });

  it("compares passwords without throwing on different lengths", () => {
    expect(passwordsMatch("correct-horse", "correct-horse")).toBe(true);
    expect(passwordsMatch("no", "correct-horse")).toBe(false);
    expect(passwordsMatch("", "correct-horse")).toBe(false);
  });
});
