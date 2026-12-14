import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres, { type Sql } from "postgres";
import * as schema from "./schema";

type Database = PostgresJsDatabase<typeof schema>;

const globalDb = globalThis as { ryadomSql?: Sql; ryadomDb?: Database };

export function databaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url)
    throw new Error("Не задан DATABASE_URL. Добавьте его в .env и перезапустите приложение.");
  return url;
}

export function getDb(): Database {
  if (!globalDb.ryadomDb) {
    const sql = postgres(databaseUrl(), { max: 10 });
    globalDb.ryadomSql = sql;
    globalDb.ryadomDb = drizzle(sql, { schema });
  }
  return globalDb.ryadomDb;
}

export async function closeDb() {
  if (globalDb.ryadomSql) await globalDb.ryadomSql.end();
  globalDb.ryadomSql = undefined;
  globalDb.ryadomDb = undefined;
}
