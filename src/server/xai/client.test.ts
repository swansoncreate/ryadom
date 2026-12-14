import { afterEach, describe, expect, it } from "vitest";
import { AppError } from "../errors";
import { createXaiClient, requireXaiClient } from "./client";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

afterEach(() => {
  delete process.env.GATEWAY_ORIGIN;
  delete process.env.GATEWAY_RPC_KEY;
});

describe("xAI client", () => {
  it("refuses to run without the gateway", () => {
    expect(() => requireXaiClient()).toThrow(AppError);
    expect(() => requireXaiClient()).toThrow(/GATEWAY_ORIGIN/);
  });

  it("sends chat, generation, and edit through the gateway", async () => {
    process.env.GATEWAY_ORIGIN = "https://gateway.example";
    process.env.GATEWAY_RPC_KEY = "rpc-key-value-long";
    const calls: { path: string; body: Record<string, unknown> }[] = [];
    const fetchImpl = fakeFetch(async (_url, init) => {
      expect(init?.headers).toMatchObject({ "x-shtora-key": "rpc-key-value-long" });
      expect(JSON.stringify(init?.headers)).not.toMatch(/api\.x\.ai|Bearer/);
      const envelope = JSON.parse(String(init?.body)) as {
        op: string;
        path: string;
        body: Record<string, unknown>;
      };
      calls.push({ path: envelope.path, body: envelope.body });
      if (envelope.path === "/v1/chat/completions") {
        return envelopeOk({ choices: [{ message: { content: "Привет" }, finish_reason: "stop" }] });
      }
      if (envelope.path === "/v1/images/generations") {
        return envelopeOk({ data: [{ b64_json: PNG.toString("base64") }] });
      }
      return envelopeOk({ data: [{ b64_json: PNG.toString("base64") }] });
    });

    const client = createXaiClient({
      fetch: fetchImpl,
      chatModel: "grok-test",
      imageModel: "grok-imagine-image-2.0",
    });
    await expect(
      client.complete({ messages: [{ role: "user", content: "hi" }], json: true }),
    ).resolves.toBe("Привет");
    const generated = await client.generateImage({ prompt: "portrait", aspectRatio: "3:4" });
    expect(generated.bytes.byteLength).toBeGreaterThan(0);
    await client.editImage({
      prompt: "new pose",
      reference: new Uint8Array([1, 2, 3, 4]),
      mediaType: "image/jpeg",
      aspectRatio: "3:4",
    });

    expect(calls.map((call) => call.path)).toEqual([
      "/v1/chat/completions",
      "/v1/images/generations",
      "/v1/images/edits",
    ]);
    expect(calls[0]?.body.model).toBe("grok-test");
    expect(calls[0]?.body.response_format).toEqual({ type: "json_object" });
    expect(calls[1]?.body).toMatchObject({
      model: "grok-imagine-image-2.0",
      aspect_ratio: "3:4",
      response_format: "b64_json",
    });
    const image = calls[2]?.body.image as { type: string; url: string };
    expect(image.type).toBe("image_url");
    expect(image.url.startsWith("data:image/jpeg;base64,")).toBe(true);
  });

  it("surfaces a refusal from a successful gateway answer", async () => {
    process.env.GATEWAY_ORIGIN = "https://gateway.example";
    process.env.GATEWAY_RPC_KEY = "rpc-key-value-long";
    const client = createXaiClient({
      fetch: fakeFetch(async () =>
        envelopeOk({
          choices: [{ message: { content: "I'm sorry, I can't help with that request." } }],
        }),
      ),
    });
    await expect(
      client.complete({ messages: [{ role: "user", content: "x" }] }),
    ).rejects.toMatchObject({
      kind: "refusal",
      retryable: false,
    });
  });
});

function envelopeOk(data: unknown) {
  return new Response(JSON.stringify({ ok: true, status: 200, data }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

function fakeFetch(onPost: (url: string, init: RequestInit) => Promise<Response>): typeof fetch {
  return (async (input, init) => onPost(String(input), init ?? {})) as typeof fetch;
}
