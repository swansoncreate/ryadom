import { AppError } from "../errors";

export type UpstreamKind =
  | "credits"
  | "auth"
  | "model"
  | "moderation"
  | "rate_limit"
  | "timeout"
  | "server"
  | "refusal"
  | "format"
  | "config"
  | "other";

const REASON_MAX = 140;

/** Strip keys, tokens, and data URLs before a reason is shown or logged. */
export function redactSecrets(raw: string): string {
  return (raw || "")
    .replace(/data:[a-z]+\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+/gi, "[data]")
    .replace(/\bBearer\s+\S+/gi, "Bearer [скрыто]")
    .replace(/\b(?:xai|sk|pk|rk|key|api[_-]?key)[-_][A-Za-z0-9_-]{6,}/gi, "[скрыто]")
    .replace(/\b(?:api[_ -]?key|token|secret|password|authorization)\s*[:=]\s*\S+/gi, (match) => {
      const name = match.split(/[:=]/)[0] ?? "secret";
      return `${name}: [скрыто]`;
    })
    .replace(/[A-Za-z0-9+/_-]{32,}={0,2}/g, "[скрыто]")
    .replace(/\s+/g, " ")
    .trim();
}

export function upstreamText(body: unknown): string {
  if (typeof body === "string") return body;
  if (!body || typeof body !== "object") return "";
  const record = body as Record<string, unknown>;
  const parts: string[] = [];
  if (typeof record.code === "string") parts.push(record.code);
  const error = record.error;
  if (typeof error === "string") parts.push(error);
  else if (error && typeof error === "object") {
    const nested = error as Record<string, unknown>;
    if (typeof nested.code === "string") parts.push(nested.code);
    if (typeof nested.message === "string") parts.push(nested.message);
  }
  if (typeof record.message === "string") parts.push(record.message);
  return [...new Set(parts.map((part) => part.trim()).filter(Boolean))].join(": ");
}

export function shortReason(body: unknown): string {
  const text = redactSecrets(upstreamText(body));
  return text.length > REASON_MAX ? `${text.slice(0, REASON_MAX - 1).trimEnd()}…` : text;
}

export function classifyUpstream(
  status: number,
  body: unknown,
): { status: number; kind: UpstreamKind; reason: string } {
  const reason = shortReason(body);
  const low = upstreamText(body).toLowerCase();
  let kind: UpstreamKind = "other";
  if (
    /spending[ -]?limit|credit|insufficient|quota|billing|payment required|balance|exhausted/.test(
      low,
    ) ||
    status === 402
  ) {
    kind = "credits";
  } else if (/moderat|content policy|safety|respect_moderation|nsfw/.test(low)) kind = "moderation";
  else if (
    /model.{0,40}(not found|not available|does not exist|unavailable|not supported)|unknown model|invalid model/.test(
      low,
    )
  ) {
    kind = "model";
  } else if (
    status === 401 ||
    status === 403 ||
    /invalid (api )?key|incorrect api key|unauthori[sz]ed|authentication/.test(low)
  ) {
    kind = "auth";
  } else if (status === 429 || /rate[\s_-]?limit|too many requests/.test(low)) kind = "rate_limit";
  else if (status === 408 || status === 504 || /timeout|timed out|deadline/.test(low))
    kind = "timeout";
  else if (status === 422 || /unprocessable|invalid image|unsupported image/.test(low))
    kind = "format";
  else if (status >= 500) kind = "server";
  return { status, kind, reason };
}

const LEAD: Record<UpstreamKind, (service: string) => string> = {
  credits: (service) => `Закончились кредиты xAI или достигнут лимит расходов — ${service} стоит.`,
  auth: (service) => `Нет доступа к ${service}: ключ xAI не принят.`,
  model: (service) => `Модель ${service} недоступна для этого ключа.`,
  moderation: () => "Фильтр xAI отклонил запрос.",
  rate_limit: (service) => `${service} просит подождать — слишком частые запросы.`,
  timeout: (service) => `${service} не успел ответить.`,
  server: (service) => `${service}: сбой на стороне xAI.`,
  format: (service) => `${service} не принял формат запроса.`,
  refusal: () => "Модель отказалась отвечать.",
  config: () => "xAI не настроен.",
  other: (service) => `${service}: ошибка xAI.`,
};

export function upstreamMessage(
  service: string,
  failure: { status: number; kind: UpstreamKind; reason: string },
): string {
  const suffix = ` (xAI ${failure.status}${failure.reason ? `: ${failure.reason}` : ""})`;
  return LEAD[failure.kind](service) + suffix;
}

/** Auth, billing, and an unknown model will not succeed on a repeat of the same call. */
export function isFatalKind(kind: string | null | undefined): boolean {
  return kind === "credits" || kind === "auth" || kind === "model" || kind === "config";
}

export function isFatalUpstream(kind: UpstreamKind): boolean {
  return isFatalKind(kind);
}

export const MODEL_REFUSED = "Модель отказалась отвечать";

const REFUSAL = [
  /\b(?:I['’]?m|I am)\s+(?:sorry|afraid)\b[^.!?\n]{0,80}\b(?:can(?:no|['’])?t|unable to|won['’]?t|not able to)\s+(?:help|assist|comply|provide|continue)/i,
  /^\W*(?:sorry[,.!]?\s+)?I\s+(?:can(?:no|['’])?t|cannot|won['’]?t|am unable to)\s+(?:help|assist|comply)/i,
  /извин[а-яё]*[^.!?\n]{0,40}не\s+(?:могу|буду)\s+(?:помочь|с\s+этим|отвечать|продолжать)/i,
];

export function isModelRefusal(text: string): boolean {
  return REFUSAL.some((pattern) => pattern.test(text));
}

export function refusalError(text: string): AppError {
  const said = redactSecrets(text).slice(0, 160);
  return new AppError(said ? `${MODEL_REFUSED}: «${said}»` : MODEL_REFUSED, {
    status: 422,
    retryable: false,
    kind: "refusal",
  });
}

export function upstreamError(service: string, status: number, body: unknown): AppError {
  const failure = classifyUpstream(status, body);
  return new AppError(upstreamMessage(service, failure), {
    status,
    retryable: !isFatalUpstream(failure.kind),
    kind: failure.kind,
  });
}
