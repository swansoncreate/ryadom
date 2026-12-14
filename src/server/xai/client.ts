import { AppError } from "../errors";
import { isModelRefusal, refusalError, upstreamError } from "./errors";

export const DEFAULT_CHAT_MODEL = "grok-4-1-fast-non-reasoning";
export const DEFAULT_IMAGE_MODEL = "grok-imagine-image-2.0";
export const XAI_BASE_URL = "https://api.x.ai";

const MISSING_KEY = "Нет ключа XAI_API_KEY. Добавьте его в .env и перезапустите приложение.";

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
  apiKey: string;
  chatModel?: string;
  imageModel?: string;
  baseUrl?: string;
  fetch?: typeof fetch;
};

let testClient: XaiClient | null = null;

/** Tests inject a double here. Production leaves it empty and uses the real key. */
export function setXaiClientForTests(client: XaiClient | null) {
  testClient = client;
}

export function getXaiClient(): XaiClient {
  return testClient ?? requireXaiClient();
}

export function createXaiClient(options: XaiClientOptions): XaiClient {
  const apiKey = options.apiKey.trim();
  if (!apiKey) throw new AppError(MISSING_KEY, { status: 503, retryable: false, kind: "config" });
  const chatModel = options.chatModel?.trim() || DEFAULT_CHAT_MODEL;
  const imageModel = options.imageModel?.trim() || DEFAULT_IMAGE_MODEL;
  const baseUrl = (options.baseUrl ?? XAI_BASE_URL).replace(/\/$/, "");
  const fetchImpl = options.fetch ?? fetch;

  return {
    complete: (input) => complete(fetchImpl, baseUrl, apiKey, chatModel, input),
    generateImage: (input) => generateImage(fetchImpl, baseUrl, apiKey, imageModel, input),
    editImage: (input) => editImage(fetchImpl, baseUrl, apiKey, imageModel, input),
  };
}

/** The product client. There is no stand-in when the key is missing. */
export function requireXaiClient(): XaiClient {
  return createXaiClient({
    apiKey: process.env.XAI_API_KEY ?? "",
    chatModel: process.env.XAI_CHAT_MODEL,
    imageModel: process.env.XAI_IMAGE_MODEL,
  });
}

async function complete(
  fetchImpl: typeof fetch,
  baseUrl: string,
  apiKey: string,
  model: string,
  input: { messages: ChatMessage[]; temperature?: number; json?: boolean },
): Promise<string> {
  const body = await postJson(fetchImpl, `${baseUrl}/v1/chat/completions`, apiKey, "чат", 45_000, {
    model,
    messages: input.messages,
    temperature: input.temperature ?? 0.7,
    ...(input.json ? { response_format: { type: "json_object" } } : {}),
  });
  const text = chatText(body);
  if (isModelRefusal(text)) throw refusalError(text);
  return text;
}

async function generateImage(
  fetchImpl: typeof fetch,
  baseUrl: string,
  apiKey: string,
  model: string,
  input: { prompt: string; aspectRatio?: string },
): Promise<ImageResult> {
  const body = await postJson(
    fetchImpl,
    `${baseUrl}/v1/images/generations`,
    apiKey,
    "Imagine",
    90_000,
    {
      model,
      prompt: input.prompt,
      n: 1,
      response_format: "b64_json",
      ...(input.aspectRatio ? { aspect_ratio: input.aspectRatio } : {}),
    },
  );
  return imageFrom(fetchImpl, body);
}

async function editImage(
  fetchImpl: typeof fetch,
  baseUrl: string,
  apiKey: string,
  model: string,
  input: { prompt: string; reference: Uint8Array; mediaType: string; aspectRatio?: string },
): Promise<ImageResult> {
  const encoded = Buffer.from(input.reference).toString("base64");
  const body = await postJson(fetchImpl, `${baseUrl}/v1/images/edits`, apiKey, "Imagine", 90_000, {
    model,
    prompt: input.prompt,
    n: 1,
    response_format: "b64_json",
    image: { type: "image_url", url: `data:${input.mediaType};base64,${encoded}` },
    ...(input.aspectRatio ? { aspect_ratio: input.aspectRatio } : {}),
  });
  return imageFrom(fetchImpl, body);
}

async function postJson(
  fetchImpl: typeof fetch,
  url: string,
  apiKey: string,
  service: string,
  timeoutMs: number,
  body: unknown,
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetchImpl(url, {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    const timedOut =
      error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    throw new AppError(
      timedOut ? `${service} не успел ответить.` : `Сеть до ${service} оборвалась.`,
      {
        status: timedOut ? 504 : 502,
        retryable: true,
        kind: timedOut ? "timeout" : "other",
      },
    );
  }
  const text = await response.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text) as unknown;
    } catch {
      parsed = text;
    }
  }
  if (!response.ok) throw upstreamError(service, response.status, parsed);
  return parsed;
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
  if (b64) return { bytes: Buffer.from(b64, "base64"), mediaType: "image/jpeg" };
  const url = typeof first?.url === "string" ? first.url : "";
  if (!url)
    throw new AppError("Imagine вернул пустую картинку.", {
      status: 502,
      retryable: true,
      kind: "other",
    });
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
