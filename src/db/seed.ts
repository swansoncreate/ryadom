import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { DEFAULT_STYLE_PROMPT } from "../domain/style";
import { SINGLE_USER_ID } from "../domain/user";
import { stylePromptVersions, userProfiles, users } from "./schema";

type Database = PostgresJsDatabase;

/** Idempotent bootstrap: one user, an empty profile, and the factory style prompt. */
export async function seed(db: Database) {
  await db.insert(users).values({ id: SINGLE_USER_ID }).onConflictDoNothing();
  await db
    .insert(userProfiles)
    .values({ userId: SINGLE_USER_ID, displayName: "Илья" })
    .onConflictDoNothing();

  const existing = await db
    .select({ id: stylePromptVersions.id })
    .from(stylePromptVersions)
    .limit(1);
  // Saved versions stay as they are. A style with no {person} still composes: the description follows the text.
  if (existing.length > 0) return;

  await db.insert(stylePromptVersions).values({
    text: DEFAULT_STYLE_PROMPT,
    isActive: true,
    isDefault: true,
  });
}
