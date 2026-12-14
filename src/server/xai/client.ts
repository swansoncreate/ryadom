import { AppError } from "../errors";
import { callXai, requireGatewayConfig } from "./gateway";
import { isModelRefusal, refusalError, upstreamError } from "./errors";

export const DEFAULT_CHAT_MODEL = "grok-4-1-fast-non-reasoning";
export const DEFAULT_IMAGE_MODEL = "grok-imagine-image-2.0";

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

export type ImageResult = { bytes: Uint8Array; mediaType: string };

export type XaiClient = {
  complete(input: {
    messages: ChatMessage[];
    temperature?: number;
    json?: boolean;
  }): Promise<string>;
  generateImage(input: { prompt: string; aspectRatio?: string }): Promise<ImageResult>;
  editImage(input: {
    prompt: string;
    reference: Uint8Array;
    mediaType: string;
    aspectRatio?: string;
  }): Promise<ImageResult>;
};

export type XaiClientOptions = {
  chatModel?: string;
  imageModel?: string;
  fetch?: typeof fetch;
};

let testClient: XaiClient | null = null;

/** Tests inject a double here. Production leaves it empty and uses the gateway. */
export function setXaiClientForTests(client: XaiClient | null) {
  testClient = client;
}

export function getXaiClient(): XaiClient {
  return testClient ?? requireXaiClient();
}

export function createXaiClient(options: XaiClientOptions = {}): XaiClient {
  const chatModel = options.chatModel?.trim() || DEFAULT_CHAT_MODEL;
  const imageModel = options.imageModel?.trim() || DEFAULT_IMAGE_MODEL;
  const fetchImpl = options.fetch ?? fetch;
  return {
    complete: (input) => complete(fetchImpl, chatModel, input),
    generateImage: (input) => generateImage(fetchImpl, imageModel, input),
    editImage: (input) => editImage(fetchImpl, imageModel, input),
  };
}

/** The product client. There is no direct xAI call and no stand-in when the gateway is not configured. */
export function requireXaiClient(): XaiClient {
  requireGatewayConfig();
  return createXaiClient({
    chatModel: process.env.XAI_CHAT_MODEL,
    imageModel: process.env.XAI_IMAGE_MODEL,
  });
}

async function complete(
  fetchImpl: typeof fetch,
  model: string,
  input: { messages: ChatMessage[]; temperature?: number; json?: boolean },
): Promise<string> {
  const data = await callXai(
    "/v1/chat/completions",
    {
      model,
      messages: input.messages,
      temperature: input.temperature ?? 0.7,
      ...(input.json ? { response_format: { type: "json_object" } } : {}),
    },
    fetchImpl,
  );
  const text = chatText(data);
  if (isModelRefusal(text)) throw refusalError(text);
  return text;
}

async function generateImage(
  fetchImpl: typeof fetch,
  model: string,
  input: { prompt: string; aspectRatio?: string },
): Promise<ImageResult> {
  const data = await callXai(
    "/v1/images/generations",
    {
      model,
      prompt: input.prompt,
      n: 1,
      response_format: "b64_json",
      ...(input.aspectRatio ? { aspect_ratio: input.aspectRatio } : {}),
    },
    fetchImpl,
  );
  return imageFrom(fetchImpl, data);
}

async function editImage(
  fetchImpl: typeof fetch,
  model: string,
  input: { prompt: string; reference: Uint8Array; mediaType: string; aspectRatio?: string },
): Promise<ImageResult> {
  const encoded = Buffer.from(input.reference).toString("base64");
  const data = await callXai(
    "/v1/images/edits",
    {
      model,
      prompt: input.prompt,
      n: 1,
      response_format: "b64_json",
      image: { type: "image_url", url: `data:${input.mediaType};base64,${encoded}` },
      ...(input.aspectRatio ? { aspect_ratio: input.aspectRatio } : {}),
    },
    fetchImpl,
  );
  return imageFrom(fetchImpl, data);
}

function chatText(body: unknown): string {
  const record = asRecord(body);
  const choice = Array.isArray(record?.choices) ? asRecord(record.choices[0]) : null;
  const message = asRecord(choice?.message);
  const content = message?.content;
  const finish = typeof choice?.finish_reason === "string" ? choice.finish_reason : "";
  if (finish === "content_filter") {
    throw upstreamError("чат", 422, { error: { message: "content_filter" } });
  }
  if (typeof content !== "string" || !content.trim()) {
    throw new AppError("Чат вернул пустой ответ.", { status: 502, retryable: true, kind: "other" });
  }
  return content.trim();
}

async function imageFrom(fetchImpl: typeof fetch, body: unknown): Promise<ImageResult> {
  const record = asRecord(body);
  const first = Array.isArray(record?.data) ? asRecord(record.data[0]) : record;
  const b64 = typeof first?.b64_json === "string" ? first.b64_json : "";
  if (b64) {
    const bytes = Buffer.from(b64, "base64");
    if (bytes.byteLength === 0) {
      throw new AppError("Imagine вернул пустую картинку.", {
        status: 502,
        retryable: true,
        kind: "other",
      });
    }
    return { bytes, mediaType: "image/jpeg" };
  }
  const url = typeof first?.url === "string" ? first.url : "";
  if (!url) {
    throw new AppError("Imagine вернул пустую картинку.", {
      status: 502,
      retryable: true,
      kind: "other",
    });
  }
  let response: Response;
  try {
    response = await fetchImpl(url, { signal: AbortSignal.timeout(30_000) });
  } catch {
    throw new AppError("Не удалось скачать картинку Imagine.", {
      status: 502,
      retryable: true,
      kind: "other",
    });
  }
  if (!response.ok) throw upstreamError("Imagine", response.status, await response.text());
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.byteLength === 0) {
    throw new AppError("Imagine вернул пустую картинку.", {
      status: 502,
      retryable: true,
      kind: "other",
    });
  }
  const mediaType = response.headers.get("content-type")?.split(";")[0]?.trim() || "image/jpeg";
  return { bytes, mediaType };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}
