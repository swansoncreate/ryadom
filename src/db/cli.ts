import "dotenv/config";
import { migrateAndSeed } from "./migrate";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("Не задан DATABASE_URL. Добавьте его в .env и повторите команду.");
  process.exit(1);
}

await migrateAndSeed(url);
console.log("База готова.");
