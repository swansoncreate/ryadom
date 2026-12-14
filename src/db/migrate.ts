import { resolve } from "node:path";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { seed } from "./seed";

export function migrationsFolder() {
  return resolve(process.cwd(), "drizzle");
}

export async function migrateAndSeed(databaseUrl: string) {
  const sql = postgres(databaseUrl, {
    max: 1,
    onnotice(notice) {
      // Drizzle creates its bookkeeping schema on every run and Postgres reports that as a notice.
      if (notice.code === "42P06" || notice.code === "42P07") return;
      if (notice.message) console.info(notice.message);
    },
  });
  try {
    const db = drizzle(sql);
    await migrate(db, { migrationsFolder: migrationsFolder() });
    await seed(db);
  } finally {
    await sql.end({ timeout: 5 });
  }
}
