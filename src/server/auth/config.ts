export const SESSION_COOKIE = "ryadom_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

export type AuthConfig =
  { ok: true; password: string; secret: string; secure: boolean } | { ok: false; error: string };

export function readAuthConfig(env: NodeJS.ProcessEnv = process.env): AuthConfig {
  const password = env.APP_PASSWORD ?? "";
  const secret = env.SESSION_SECRET ?? "";
  if (!password) {
    return {
      ok: false,
      error: "Не задан APP_PASSWORD. Добавьте его в .env и перезапустите приложение.",
    };
  }
  if (secret.length < 16) {
    return {
      ok: false,
      error:
        "SESSION_SECRET не задан или короче 16 символов. Добавьте его в .env и перезапустите приложение.",
    };
  }
  const secure = env.COOKIE_SECURE === "1" || env.COOKIE_SECURE === "true";
  return { ok: true, password, secret, secure };
}
