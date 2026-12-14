import { sql, type SQL, type SQLWrapper } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import {
  BODY_TYPES,
  CHARACTER_STATUSES,
  CITIES,
  CLOTHING_STYLES,
  codesOf,
  EYE_COLORS,
  HAIR_COLORS,
  HAIR_LENGTHS,
  INTERESTS,
  JOB_KINDS,
  JOB_STATUSES,
  LOOKS,
  MESSAGE_ROLES,
  PHOTO_STATUSES,
  SWIPE_DIRECTIONS,
  TRAITS,
  AGE_MAX,
  AGE_MIN,
  HEIGHT_MAX,
  HEIGHT_MIN,
} from "../domain/attributes";
import { STYLE_PROMPT_LIMIT } from "../domain/style";

export type PromptAnswer = { question: string; answer: string };

function assertCodes(values: readonly string[]) {
  for (const value of values) {
    if (!/^[a-z0-9_]+$/.test(value)) throw new Error(`Недопустимый код атрибута: ${value}`);
  }
}

function oneOf(column: SQLWrapper, values: readonly string[]): SQL {
  assertCodes(values);
  return sql`${column} in (${sql.raw(values.map((value) => `'${value}'`).join(", "))})`;
}

function codesWithin(column: SQLWrapper, values: readonly string[]): SQL {
  assertCodes(values);
  return sql`${column} <@ array[${sql.raw(values.map((value) => `'${value}'`).join(", "))}]::text[]`;
}

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const users = pgTable("users", {
  id: uuid("id").primaryKey(),
  createdAt: createdAt(),
});

export const userProfiles = pgTable(
  "user_profiles",
  {
    userId: uuid("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    displayName: text("display_name").notNull(),
    city: text("city"),
    bio: text("bio").notNull().default(""),
    job: text("job").notNull().default(""),
    interests: text("interests")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("user_profiles_name_check", sql`char_length(${table.displayName}) between 1 and 40`),
    check(
      "user_profiles_city_check",
      sql`${table.city} is null or ${oneOf(table.city, codesOf(CITIES))}`,
    ),
    check(
      "user_profiles_interests_check",
      sql`cardinality(${table.interests}) <= 8 and ${codesWithin(table.interests, codesOf(INTERESTS))}`,
    ),
  ],
);

export const userFilters = pgTable("user_filters", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  filters: jsonb("filters").notNull().default({}),
  filterKey: text("filter_key").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const stylePromptVersions = pgTable(
  "style_prompt_versions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    text: text("text").notNull(),
    isActive: boolean("is_active").notNull().default(false),
    isDefault: boolean("is_default").notNull().default(false),
    createdAt: createdAt(),
  },
  (table) => [
    check(
      "style_prompt_versions_text_check",
      sql`char_length(${table.text}) between 1 and ${sql.raw(String(STYLE_PROMPT_LIMIT))}`,
    ),
    uniqueIndex("style_prompt_versions_one_active")
      .on(table.isActive)
      .where(sql`${table.isActive} = true`),
  ],
);

export const characters = pgTable(
  "characters",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    status: text("status").notNull().default("generating"),
    age: smallint("age").notNull(),
    heightCm: smallint("height_cm").notNull(),
    bodyType: text("body_type").notNull(),
    hairColor: text("hair_color").notNull(),
    hairLength: text("hair_length").notNull(),
    eyeColor: text("eye_color").notNull(),
    look: text("look").notNull(),
    clothingStyle: text("clothing_style").notNull(),
    city: text("city").notNull(),
    interests: text("interests")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    traits: text("traits")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    name: text("name").notNull().default(""),
    bio: text("bio").notNull().default(""),
    job: text("job").notNull().default(""),
    persona: text("persona").notNull().default(""),
    speechStyle: text("speech_style").notNull().default(""),
    promptAnswers: jsonb("prompt_answers").$type<PromptAnswer[]>().notNull().default([]),
    appearanceHash: text("appearance_hash").notNull(),
    seed: bigint("seed", { mode: "number" }).notNull(),
    filterKey: text("filter_key").notNull().default(""),
    createdAt: createdAt(),
  },
  (table) => [
    check("characters_status_check", oneOf(table.status, CHARACTER_STATUSES)),
    check(
      "characters_age_check",
      sql`${table.age} between ${sql.raw(String(AGE_MIN))} and ${sql.raw(String(AGE_MAX))}`,
    ),
    check(
      "characters_height_check",
      sql`${table.heightCm} between ${sql.raw(String(HEIGHT_MIN))} and ${sql.raw(String(HEIGHT_MAX))}`,
    ),
    check("characters_body_type_check", oneOf(table.bodyType, codesOf(BODY_TYPES))),
    check("characters_hair_color_check", oneOf(table.hairColor, codesOf(HAIR_COLORS))),
    check("characters_hair_length_check", oneOf(table.hairLength, codesOf(HAIR_LENGTHS))),
    check("characters_eye_color_check", oneOf(table.eyeColor, codesOf(EYE_COLORS))),
    check("characters_look_check", oneOf(table.look, codesOf(LOOKS))),
    check("characters_clothing_style_check", oneOf(table.clothingStyle, codesOf(CLOTHING_STYLES))),
    check("characters_city_check", oneOf(table.city, codesOf(CITIES))),
    check(
      "characters_interests_check",
      sql`cardinality(${table.interests}) <= 5 and ${codesWithin(table.interests, codesOf(INTERESTS))}`,
    ),
    check(
      "characters_traits_check",
      sql`cardinality(${table.traits}) <= 4 and ${codesWithin(table.traits, codesOf(TRAITS))}`,
    ),
    uniqueIndex("characters_appearance_hash_uidx").on(table.appearanceHash),
    index("characters_status_age_idx").on(table.status, table.age),
    index("characters_height_idx").on(table.heightCm),
    index("characters_city_idx").on(table.city),
    index("characters_interests_gin").using("gin", table.interests),
  ],
);

export const characterPhotos = pgTable(
  "character_photos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    characterId: uuid("character_id")
      .notNull()
      .references(() => characters.id, { onDelete: "cascade" }),
    position: smallint("position").notNull(),
    isReference: boolean("is_reference").notNull().default(false),
    filePath: text("file_path"),
    thumbPath: text("thumb_path"),
    prompt: text("prompt").notNull().default(""),
    styleVersionId: uuid("style_version_id").references(() => stylePromptVersions.id),
    model: text("model"),
    status: text("status").notNull().default("pending"),
    createdAt: createdAt(),
  },
  (table) => [
    check("character_photos_position_check", sql`${table.position} between 1 and 3`),
    check(
      "character_photos_reference_check",
      sql`${table.isReference} = false or ${table.position} = 1`,
    ),
    check("character_photos_status_check", oneOf(table.status, PHOTO_STATUSES)),
    uniqueIndex("character_photos_character_position_uidx").on(table.characterId, table.position),
    uniqueIndex("character_photos_one_reference")
      .on(table.characterId)
      .where(sql`${table.isReference} = true`),
  ],
);

export const generationJobs = pgTable(
  "generation_jobs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: text("kind").notNull(),
    filterKey: text("filter_key"),
    payload: jsonb("payload").notNull().default({}),
    status: text("status").notNull().default("queued"),
    attempts: integer("attempts").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(3),
    lockedAt: timestamp("locked_at", { withTimezone: true }),
    runAfter: timestamp("run_after", { withTimezone: true }).notNull().defaultNow(),
    error: text("error"),
    errorKind: text("error_kind"),
    createdAt: createdAt(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (table) => [
    check("generation_jobs_kind_check", oneOf(table.kind, JOB_KINDS)),
    check("generation_jobs_status_check", oneOf(table.status, JOB_STATUSES)),
    check(
      "generation_jobs_attempts_check",
      sql`${table.attempts} >= 0 and ${table.maxAttempts} >= 1`,
    ),
    check(
      "generation_jobs_batch_key_check",
      sql`${table.kind} <> 'batch' or ${table.filterKey} is not null`,
    ),
    index("generation_jobs_claim_idx").on(table.status, table.runAfter),
    uniqueIndex("generation_jobs_one_active_batch")
      .on(table.filterKey)
      .where(sql`${table.kind} = 'batch' and ${table.status} in ('queued', 'running')`),
  ],
);

export const swipes = pgTable(
  "swipes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    characterId: uuid("character_id")
      .notNull()
      .references(() => characters.id, { onDelete: "cascade" }),
    direction: text("direction").notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    check("swipes_direction_check", oneOf(table.direction, SWIPE_DIRECTIONS)),
    uniqueIndex("swipes_user_character_uidx").on(table.userId, table.characterId),
  ],
);

export const matches = pgTable(
  "matches",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    characterId: uuid("character_id")
      .notNull()
      .references(() => characters.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
    openedAt: timestamp("opened_at", { withTimezone: true }),
  },
  (table) => [uniqueIndex("matches_user_character_uidx").on(table.userId, table.characterId)],
);

export const messages = pgTable(
  "messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    matchId: uuid("match_id")
      .notNull()
      .references(() => matches.id, { onDelete: "cascade" }),
    role: text("role").notNull(),
    body: text("body").notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    check("messages_role_check", oneOf(table.role, MESSAGE_ROLES)),
    check("messages_body_check", sql`char_length(${table.body}) between 1 and 4000`),
    index("messages_match_created_idx").on(table.matchId, table.createdAt),
  ],
);

/** Test frames for the style page. They are not characters and never enter the deck. */
export const stylePreviews = pgTable(
  "style_previews",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    styleVersionId: uuid("style_version_id").references(() => stylePromptVersions.id),
    prompt: text("prompt").notNull(),
    filePath: text("file_path"),
    status: text("status").notNull().default("pending"),
    error: text("error"),
    createdAt: createdAt(),
  },
  (table) => [check("style_previews_status_check", oneOf(table.status, PHOTO_STATUSES))],
);
