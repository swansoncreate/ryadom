import "dotenv/config";
import { migrateAndSeed } from "../db/migrate";
import { registerChatHandler } from "./chat/reply";
import { registerGenerationHandlers } from "./generation/handlers";
import { startJobWorker } from "./jobs/worker";

let started = false;

/** Apply migrations once per process. Safe to call on every request. */
export function boot() {
  if (started) return;
  started = true;
  void prepareDatabase();
}

async function prepareDatabase() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("Не задан DATABASE_URL. База не подключена.");
    return;
  }
  for (let attempt = 1; attempt <= 30; attempt += 1) {
    try {
      await migrateAndSeed(url);
      registerGenerationHandlers();
      registerChatHandler();
      startJobWorker();
      console.log("База готова.");
      return;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`База недоступна (попытка ${attempt}): ${message}`);
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
  }
  console.error("Не удалось подключить базу. Проверьте DATABASE_URL и что Postgres запущен.");
}
