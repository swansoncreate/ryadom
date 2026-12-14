import { afterEach, describe, expect, it } from "vitest";
import { handleHealth } from "./health";

afterEach(() => {
  delete process.env.GATEWAY_ORIGIN;
  delete process.env.GATEWAY_RPC_KEY;
});

describe("GET /api/health", () => {
  it("returns the app as up and the gateway state", async () => {
    const missing = await handleHealth();
    expect(missing.status).toBe(200);
    await expect(missing.json()).resolves.toEqual({ status: "ok", gateway: "unreachable" });

    process.env.GATEWAY_ORIGIN = "https://gateway.example";
    process.env.GATEWAY_RPC_KEY = "rpc-key-value-long";
    const response = await handleHealth(
      (async () =>
        new Response(JSON.stringify({ ok: true, gw: 1, maxBodyBytes: 41943040, hasKey: true }), {
          status: 200,
          headers: { "content-type": "application/json" },
        })) as typeof fetch,
    );
    expect(response.headers.get("content-type")).toContain("application/json");
    const body = (await response.json()) as { status: string; gateway: string };
    expect(body).toEqual({ status: "ok", gateway: "ok" });
    expect(JSON.stringify(body)).not.toContain("rpc-key-value-long");
  });
});
