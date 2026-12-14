import { describe, expect, it } from "vitest";
import { AppError } from "../errors";
import { createXaiClient, requireXaiClient } from "./client";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

describe("xAI client", () => {
  it("refuses to run without a key", () => {
    expect(() => createXaiClient({ apiKey: "  " })).toThrow(AppError);
    const previous = process.env.XAI_API_KEY;
    delete process.env.XAI_API_KEY;
    try {
      expect(() => requireXaiClient()).toThrow(/XAI_API_KEY/);
    } finally {
      if (previous === undefined) delete process.env.XAI_API_KEY;
      else process.env.XAI_API_KEY = previous;
    }
  });

  it("sends chat, generation, and edit requests to the direct xAI endpoints", async () => {
    const calls: { url: string; body: Record<string, unknown> }[] = [];
    const fetchImpl = fakeFetch(
      async (url, init) => {
        const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
        calls.push({ url, body });
        expect(init?.headers).toMatchObject({ authorization: "Bearer test-key" });
        if (url.endsWith("/v1/chat/completions")) {
          return json({ choices: [{ message: { content: "Привет" }, finish_reason: "stop" }] });
        }
        if (url.endsWith("/v1/images/generations")) {
          return json({ data: [{ b64_json: PNG.toString("base64") }] });
        }
        return json({ data: [{ url: "https://images.example/photo.jpg" }] });
      },
      async (url) => {
        expect(url).toBe("https://images.example/photo.jpg");
        return new Response(PNG, { status: 200, headers: { "content-type": "image/jpeg" } });
      },
    );

    const client = createXaiClient({
      apiKey: "test-key",
      fetch: fetchImpl,
      chatModel: "grok-test",
      imageModel: "grok-imagine-image-2.0",
    });
    await expect(
      client.complete({ messages: [{ role: "user", content: "hi" }], json: true }),
    ).resolves.toBe("Привет");
    const generated = await client.generateImage({ prompt: "portrait", aspectRatio: "3:4" });
    expect(generated.bytes.byteLength).toBeGreaterThan(0);
    const reference = new Uint8Array([1, 2, 3, 4]);
    const edited = await client.editImage({
      prompt: "new pose",
      reference,
      mediaType: "image/jpeg",
      aspectRatio: "3:4",
    });
    expect(edited.mediaType).toBe("image/jpeg");

    expect(calls.map((call) => call.url)).toEqual([
      "https://api.x.ai/v1/chat/completions",
      "https://api.x.ai/v1/images/generations",
      "https://api.x.ai/v1/images/edits",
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
    expect(calls[2]?.url.endsWith("/v1/images/edits")).toBe(true);
  });

  it("surfaces a refusal and a moderation response as errors", async () => {
    const refusing = createXaiClient({
      apiKey: "test-key",
      fetch: fakeFetch(async () =>
        json({ choices: [{ message: { content: "I'm sorry, I can't help with that request." } }] }),
      ),
    });
    await expect(
      refusing.complete({ messages: [{ role: "user", content: "x" }] }),
    ).rejects.toMatchObject({ kind: "refusal", retryable: false });

    const moderated = createXaiClient({
      apiKey: "test-key",
      fetch: fakeFetch(
        async () =>
          new Response(JSON.stringify({ error: { message: "content moderation" } }), {
            status: 422,
          }),
      ),
    });
    await expect(moderated.generateImage({ prompt: "portrait" })).rejects.toMatchObject({
      kind: "moderation",
      retryable: true,
    });
  });
});

function json(body: unknown) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

function fakeFetch(
  onPost: (url: string, init: RequestInit) => Promise<Response>,
  onGet: (url: string) => Promise<Response> = async () => new Response("missing", { status: 404 }),
): typeof fetch {
  return (async (input, init) => {
    const url = String(input);
    if ((init?.method ?? "GET").toUpperCase() === "GET") return onGet(url);
    return onPost(url, init ?? {});
  }) as typeof fetch;
}
