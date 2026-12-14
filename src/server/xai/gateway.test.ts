import { afterEach, describe, expect, it } from "vitest";
import { AppError } from "../errors";
import { callXai, probeGateway, setMaxBodyBytesForTests } from "./gateway";

const ORIGIN = "https://gateway.example";
const KEY = "rpc-key-value-long";

afterEach(() => {
  delete process.env.GATEWAY_ORIGIN;
  delete process.env.GATEWAY_RPC_KEY;
  setMaxBodyBytesForTests(null);
});

describe("gateway transport", () => {
  it("sends op xai and unwraps a successful answer", async () => {
    process.env.GATEWAY_ORIGIN = ORIGIN;
    process.env.GATEWAY_RPC_KEY = KEY;
    const fetchImpl = fakeFetch(async (_url, init) => {
      expect(init?.headers).toMatchObject({ "x-shtora-key": KEY });
      const body = JSON.parse(String(init?.body)) as {
        op: string;
        path: string;
        body: { model: string };
      };
      expect(body.op).toBe("xai");
      expect(body.path).toBe("/v1/chat/completions");
      expect(body.body.model).toBe("grok-test");
      return json({
        ok: true,
        status: 200,
        data: { choices: [{ message: { content: "Привет" } }] },
      });
    });
    const data = (await callXai(
      "/v1/chat/completions",
      { model: "grok-test", messages: [] },
      fetchImpl,
    )) as {
      choices: { message: { content: string } }[];
    };
    expect(data.choices[0]?.message.content).toBe("Привет");
  });

  it("maps an upstream credit denial to a non-retryable credits error", async () => {
    process.env.GATEWAY_ORIGIN = ORIGIN;
    process.env.GATEWAY_RPC_KEY = KEY;
    const fetchImpl = fakeFetch(async () =>
      json({
        ok: false,
        kind: "upstream",
        status: 403,
        reason: JSON.stringify({
          code: "permission-denied",
          error: "Your team has used all available credits or reached its monthly spending limit",
        }),
      }),
    );
    await expect(callXai("/v1/chat/completions", { model: "m" }, fetchImpl)).rejects.toMatchObject({
      kind: "credits",
      retryable: false,
    });
  });

  it("treats gateway 401 as a non-retryable config error and hides the key", async () => {
    process.env.GATEWAY_ORIGIN = ORIGIN;
    process.env.GATEWAY_RPC_KEY = KEY;
    const fetchImpl = fakeFetch(
      async () =>
        new Response(JSON.stringify({ ok: false, kind: "auth", reason: `bad ${KEY}` }), {
          status: 401,
        }),
    );
    try {
      await callXai("/v1/images/generations", { model: "m", prompt: "x" }, fetchImpl);
      throw new Error("expected a rejection");
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      const app = error as AppError;
      expect(app.kind).toBe("config");
      expect(app.retryable).toBe(false);
      expect(app.status).toBe(401);
      expect(app.message).toMatch(/GATEWAY_RPC_KEY/);
      expect(app.message).not.toContain(KEY);
    }
  });

  it("maps a timeout and refuses an edit larger than maxBodyBytes", async () => {
    process.env.GATEWAY_ORIGIN = ORIGIN;
    process.env.GATEWAY_RPC_KEY = KEY;
    const timingOut = fakeFetch(async () => {
      throw Object.assign(new Error("timed out"), { name: "TimeoutError" });
    });
    await expect(
      callXai("/v1/images/generations", { model: "m" }, timingOut),
    ).rejects.toMatchObject({
      kind: "timeout",
      retryable: true,
    });

    setMaxBodyBytesForTests(80);
    const fetchImpl = fakeFetch(async () => json({ ok: true, status: 200, data: {} }));
    await expect(
      callXai("/v1/images/edits", { model: "m", prompt: "x".repeat(200) }, fetchImpl),
    ).rejects.toMatchObject({
      status: 413,
      retryable: false,
    });
  });

  it("reports version states without the key", async () => {
    process.env.GATEWAY_ORIGIN = ORIGIN;
    process.env.GATEWAY_RPC_KEY = KEY;
    await expect(
      probeGateway(
        fakeFetch(async () => json({ ok: true, gw: 1, maxBodyBytes: 1000, hasKey: true })),
      ),
    ).resolves.toBe("ok");
    await expect(
      probeGateway(fakeFetch(async () => json({ ok: true, gw: 1, hasKey: false }))),
    ).resolves.toBe("nokey");
    await expect(
      probeGateway(fakeFetch(async () => new Response("no", { status: 401 }))),
    ).resolves.toBe("unauthorized");
    await expect(
      probeGateway(
        fakeFetch(async () => {
          throw new Error("down");
        }),
      ),
    ).resolves.toBe("unreachable");
  });
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function fakeFetch(onPost: (url: string, init: RequestInit) => Promise<Response>): typeof fetch {
  return (async (input, init) => {
    expect(String(input)).toBe(`${ORIGIN}/api/gw`);
    expect(init?.method).toBe("POST");
    return onPost(String(input), init ?? {});
  }) as typeof fetch;
}
