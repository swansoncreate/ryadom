import { AppError } from "../errors";
import { redactSecrets, upstreamError } from "./errors";

/** Published gateway contract: 40 MiB, one attempt, 120 s. */
export const DEFAULT_MAX_BODY_BYTES = 40 * 1024 * 1024;
export const GATEWAY_TIMEOUT_MS = 120_000;

export type GatewayState = "ok" | "nokey" | "unreachable" | "unauthorized";

type GatewayConfig = { origin: string; rpcKey: string };

let maxBodyBytes = DEFAULT_MAX_BODY_BYTES;

export function setMaxBodyBytesForTests(value: number | null) {
  maxBodyBytes = value ?? DEFAULT_MAX_BODY_BYTES;
}

export function currentMaxBodyBytes(): number {
  return maxBodyBytes;
}

export function readGatewayConfig(env: NodeJS.ProcessEnv = process.env): GatewayConfig | null {
  const origin = (env.GATEWAY_ORIGIN ?? "").trim().replace(/\/$/, "");
  const rpcKey = (env.GATEWAY_RPC_KEY ?? "").trim();
  if (!origin || !rpcKey) return null;
  return { origin, rpcKey };
}

export function requireGatewayConfig(): GatewayConfig {
  const config = readGatewayConfig();
  if (config) return config;
  const origin = Boolean(process.env.GATEWAY_ORIGIN?.trim());
  const key = Boolean(process.env.GATEWAY_RPC_KEY?.trim());
  const missing =
    !origin && !key
      ? "GATEWAY_ORIGIN и GATEWAY_RPC_KEY"
      : !origin
        ? "GATEWAY_ORIGIN"
        : "GATEWAY_RPC_KEY";
  throw new AppError(`Не задан ${missing}. Добавьте его в .env и перезапустите приложение.`, {
    status: 503,
    retryable: false,
    kind: "config",
  });
}

/** POST {op:'xai'} and return the unwrapped xAI body. */
export async function callXai(
  path: string,
  body: Record<string, unknown>,
  fetchImpl: typeof fetch = fetch,
): Promise<unknown> {
  const config = requireGatewayConfig();
  const raw = JSON.stringify({ op: "xai", method: "POST", path, body });
  if (new TextEncoder().encode(raw).byteLength > maxBodyBytes) {
    throw new AppError("Запрос к шлюзу слишком большой для правки фото.", {
      status: 413,
      retryable: false,
      kind: "format",
    });
  }
  const response = await postGateway(config, raw, fetchImpl);
  const parsed = await readEnvelope(response, config.rpcKey);
  const service = path.startsWith("/v1/chat/") ? "чат" : "Imagine";
  if (parsed.ok !== true) throw gatewayFailure(service, parsed, config.rpcKey);
  return parsed.data ?? null;
}

export async function probeGateway(fetchImpl: typeof fetch = fetch): Promise<GatewayState> {
  const config = readGatewayConfig();
  if (!config) return process.env.GATEWAY_ORIGIN?.trim() ? "unauthorized" : "unreachable";
  let response: Response;
  try {
    response = await fetchImpl(`${config.origin}/api/gw`, {
      method: "POST",
      headers: gatewayHeaders(config.rpcKey),
      body: JSON.stringify({ op: "version" }),
      signal: AbortSignal.timeout(4_000),
    });
  } catch {
    return "unreachable";
  }
  if (response.status === 401) return "unauthorized";
  let body: Record<string, unknown> | null;
  try {
    const parsed = (await response.json()) as unknown;
    body = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
  } catch {
    return "unreachable";
  }
  if (!body) return "unreachable";
  if (body.ok === true) {
    if (typeof body.maxBodyBytes === "number" && body.maxBodyBytes > 0)
      maxBodyBytes = body.maxBodyBytes;
    return body.hasKey === true ? "ok" : "nokey";
  }
  if (body.kind === "no_key") return "nokey";
  if (body.kind === "auth" || response.status === 401) return "unauthorized";
  return "unreachable";
}

async function postGateway(
  config: GatewayConfig,
  raw: string,
  fetchImpl: typeof fetch,
): Promise<Response> {
  try {
    return await fetchImpl(`${config.origin}/api/gw`, {
      method: "POST",
      headers: gatewayHeaders(config.rpcKey),
      body: raw,
      signal: AbortSignal.timeout(GATEWAY_TIMEOUT_MS),
    });
  } catch (error) {
    const timedOut =
      error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    throw new AppError(timedOut ? "Шлюз не успел ответить." : "Сеть до шлюза оборвалась.", {
      status: timedOut ? 504 : 502,
      retryable: true,
      kind: timedOut ? "timeout" : "other",
    });
  }
}

async function readEnvelope(response: Response, rpcKey: string): Promise<Record<string, unknown>> {
  const text = await response.text();
  if (response.status === 401) throw unauthorized();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text) as unknown;
    } catch {
      parsed = null;
    }
  }
  const record = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
  if (response.ok && record?.ok === true) return record;
  if (record) throw gatewayFailure("чат", record, rpcKey);
  throw new AppError("Шлюз вернул непонятный ответ.", {
    status: response.status || 502,
    retryable: true,
    kind: "other",
  });
}

function gatewayFailure(service: string, body: Record<string, unknown>, rpcKey: string): AppError {
  const kind = typeof body.kind === "string" ? body.kind : "upstream";
  const reason = redact(typeof body.reason === "string" ? body.reason : "", rpcKey);
  if (kind === "auth") return unauthorized();
  if (kind === "no_key") {
    return new AppError("У шлюза нет доступа к моделям xAI.", {
      status: 503,
      retryable: false,
      kind: "config",
    });
  }
  if (kind === "timeout") {
    return new AppError(`${service} не успел ответить.`, {
      status: 504,
      retryable: true,
      kind: "timeout",
    });
  }
  if (kind === "network") {
    return new AppError("Сеть до шлюза оборвалась.", {
      status: 502,
      retryable: true,
      kind: "other",
    });
  }
  if (kind === "too_large") {
    return new AppError("Запрос к шлюзу слишком большой.", {
      status: 413,
      retryable: false,
      kind: "format",
    });
  }
  if (kind === "not_allowed" || kind === "format") {
    return new AppError("Шлюз не принял запрос.", {
      status: 400,
      retryable: false,
      kind: "format",
    });
  }
  const status = typeof body.status === "number" ? body.status : 502;
  let upstream: unknown;
  try {
    upstream = reason ? (JSON.parse(reason) as unknown) : { error: reason };
  } catch {
    upstream = { error: reason };
  }
  return upstreamError(service, status, upstream);
}

function unauthorized(): AppError {
  return new AppError(
    "Шлюз не принял ключ. Проверьте GATEWAY_RPC_KEY и перезапустите приложение.",
    {
      status: 401,
      retryable: false,
      kind: "config",
    },
  );
}

function gatewayHeaders(rpcKey: string): Record<string, string> {
  return { "content-type": "application/json", "x-shtora-key": rpcKey };
}

function redact(text: string, secret: string): string {
  const stripped = secret.length >= 8 ? text.split(secret).join("[скрыто]") : text;
  return redactSecrets(stripped);
}
