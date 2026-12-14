import { migrateAndSeed } from "./migrate";

export async function setup() {
  const url = process.env.DATABASE_URL;
  if (!url) return;
  await migrateAndSeed(url);
}
