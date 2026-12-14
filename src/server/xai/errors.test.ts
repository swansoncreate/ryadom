import { describe, expect, it } from "vitest";
import {
  classifyUpstream,
  isModelRefusal,
  redactSecrets,
  upstreamError,
  upstreamMessage,
} from "./errors";

describe("xAI errors", () => {
  it("redacts keys and classifies auth, credits, and moderation", () => {
    expect(
      redactSecrets("bad key sk-abcdefghijklmnopqrstuvwxyz and Bearer secret-token"),
    ).not.toMatch(/sk-|secret-token/);
    expect(classifyUpstream(401, { error: { message: "Incorrect API key" } }).kind).toBe("auth");
    expect(classifyUpstream(402, { error: { message: "team has run out of credits" } }).kind).toBe(
      "credits",
    );
    expect(classifyUpstream(422, { error: { message: "content moderation" } }).kind).toBe(
      "moderation",
    );
    const message = upstreamMessage(
      "Imagine",
      classifyUpstream(401, {
        error: { message: "Incorrect API key sk-abcdefghijklmnopqrstuvwxyz" },
      }),
    );
    expect(message).toContain("xAI 401");
    expect(message).not.toMatch(/sk-/);
  });

  it("treats a 403 spending-limit denial as a non-retryable credit error", () => {
    const body = {
      code: "permission-denied",
      error: "Your team has used all available credits or reached its monthly spending limit",
    };
    const failure = classifyUpstream(403, body);
    expect(failure.kind).toBe("credits");
    const error = upstreamError("чат", 403, body);
    expect(error.kind).toBe("credits");
    expect(error.retryable).toBe(false);
    expect(error.message).toMatch(/кредит/);
    expect(error.message).toContain("xAI 403");
  });

  it("recognises a model refusal", () => {
    expect(isModelRefusal("I'm sorry, I can't help with that request.")).toBe(true);
    expect(isModelRefusal("Привет! Давай про кино.")).toBe(false);
  });
});
