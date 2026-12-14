import { and, arrayOverlaps, asc, eq, inArray, sql, type SQL } from "drizzle-orm";
import { getDb } from "../../db/client";
import {
  characterPhotos,
  characters,
  matches,
  swipes,
  userFilters,
  userProfiles,
} from "../../db/schema";
import { CITIES, INTERESTS, labelOf, type SwipeDirection } from "../../domain/attributes";
import { filterKey, normalizeFilters, type DeckFilters } from "../../domain/filters";
import { SINGLE_USER_ID } from "../../domain/user";
import { AppError } from "../errors";
import { enqueueJob } from "../jobs/store";
import { fatalBlocker, generationActive } from "../generation/stop";
import { enqueueFirstMessage } from "../chat/reply";
import { characterLikesBack } from "../matches/decide";

export type DeckCard = {
  id: string;
  name: string;
  age: number;
  city: string;
  job: string;
  interests: { code: string; label: string; shared: boolean }[];
  photos: { id: string; url: string }[];
};

const LOW_DECK = 10;

export async function loadDeck(userId = SINGLE_USER_ID): Promise<DeckCard[]> {
  const filters = await readFilters(userId);
  return cardsFor(userId, filters);
}

export async function deckState(userId = SINGLE_USER_ID, options?: { retry?: boolean }) {
  let filters: DeckFilters = {};
  try {
    filters = await readFilters(userId);
    const total = await countMatching(userId, filters);
    const busy = await generationActive();
    const blocked = busy ? null : await fatalBlocker();
    if (total < LOW_DECK && !busy && (options?.retry || !blocked)) await enqueueBatch(filters);
    const generating = await generationActive();
    const cards = await cardsFor(userId, filters);
    const failure = generating ? null : await fatalBlocker();
    return {
      cards,
      total,
      filters,
      generating,
      error: !generating && cards.length === 0 ? failure : null,
    };
  } catch (error) {
    console.error(error);
    return {
      cards: [],
      total: 0,
      filters,
      generating: false,
      error: "Не удалось загрузить колоду.",
    };
  }
}

/** The owner asked to try again after a credits, auth, or model failure. */
export async function retryDeck(userId = SINGLE_USER_ID) {
  return deckState(userId, { retry: true });
}

export async function saveFilters(input: unknown, userId = SINGLE_USER_ID) {
  const filters = normalizeFilters(input);
  await getDb()
    .insert(userFilters)
    .values({ userId, filters, filterKey: filterKey(filters), updatedAt: new Date() })
    .onConflictDoUpdate({
      target: userFilters.userId,
      set: { filters, filterKey: filterKey(filters), updatedAt: new Date() },
    });
  const state = await deckState(userId);
  return { filters: state.filters, total: state.total };
}

async function cardsFor(userId: string, filters: DeckFilters): Promise<DeckCard[]> {
  const rows = await getDb()
    .select()
    .from(characters)
    .where(matchWhere(userId, filters))
    .orderBy(asc(characters.createdAt))
    .limit(20);
  if (rows.length === 0) return [];
  const photos = await getDb()
    .select({
      id: characterPhotos.id,
      characterId: characterPhotos.characterId,
      position: characterPhotos.position,
    })
    .from(characterPhotos)
    .where(
      and(
        inArray(
          characterPhotos.characterId,
          rows.map((row) => row.id),
        ),
        eq(characterPhotos.status, "ready"),
      ),
    )
    .orderBy(asc(characterPhotos.position));
  const byCharacter = new Map<string, { id: string; url: string }[]>();
  for (const photo of photos) {
    const list = byCharacter.get(photo.characterId) ?? [];
    list.push({ id: photo.id, url: `/api/media/photos/${photo.id}` });
    byCharacter.set(photo.characterId, list);
  }
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    age: row.age,
    city: labelOf(CITIES, row.city),
    job: row.job,
    interests: row.interests.map((code) => ({
      code,
      label: labelOf(INTERESTS, code),
      shared: filters.interests?.includes(code) ?? false,
    })),
    photos: byCharacter.get(row.id) ?? [],
  }));
}

async function readFilters(userId: string): Promise<DeckFilters> {
  const [row] = await getDb()
    .select({ filters: userFilters.filters })
    .from(userFilters)
    .where(eq(userFilters.userId, userId))
    .limit(1);
  return normalizeFilters(row?.filters ?? {});
}

async function countMatching(userId: string, filters: DeckFilters): Promise<number> {
  const [row] = await getDb()
    .select({ total: sql<number>`count(*)::int` })
    .from(characters)
    .where(matchWhere(userId, filters));
  return row?.total ?? 0;
}

async function enqueueBatch(filters: DeckFilters) {
  await enqueueJob({
    kind: "batch",
    filterKey: filterKey(filters),
    payload: { count: 6, filters },
    maxAttempts: 1,
  });
}

function matchWhere(userId: string, filters: DeckFilters) {
  const parts: SQL[] = [
    eq(characters.status, "ready"),
    sql`not exists (select 1 from ${swipes} where ${swipes.userId} = ${userId} and ${swipes.characterId} = ${characters.id})`,
  ];
  if (filters.age)
    parts.push(sql`${characters.age} between ${filters.age.min} and ${filters.age.max}`);
  if (filters.heightCm)
    parts.push(
      sql`${characters.heightCm} between ${filters.heightCm.min} and ${filters.heightCm.max}`,
    );
  const lists = [
    [characters.bodyType, filters.bodyType],
    [characters.hairColor, filters.hairColor],
    [characters.hairLength, filters.hairLength],
    [characters.eyeColor, filters.eyeColor],
    [characters.look, filters.look],
    [characters.clothingStyle, filters.clothingStyle],
    [characters.city, filters.city],
  ] as const;
  for (const [column, values] of lists) {
    if (values?.length) parts.push(inArray(column, values));
  }
  if (filters.interests?.length) parts.push(arrayOverlaps(characters.interests, filters.interests));
  return and(...parts);
}

export async function recordSwipe(
  input: { characterId: string; direction: SwipeDirection },
  userId = SINGLE_USER_ID,
) {
  const [character] = await getDb()
    .select({ id: characters.id, status: characters.status })
    .from(characters)
    .where(eq(characters.id, input.characterId))
    .limit(1);
  if (!character || character.status !== "ready")
    throw new AppError("Анкета недоступна.", { status: 404 });
  const [existing] = await getDb()
    .select({ id: swipes.id })
    .from(swipes)
    .where(and(eq(swipes.userId, userId), eq(swipes.characterId, input.characterId)))
    .limit(1);
  if (existing) return { ok: true as const, matched: false };

  let liked = false;
  if (input.direction === "like") {
    const [full] = await getDb()
      .select()
      .from(characters)
      .where(eq(characters.id, input.characterId))
      .limit(1);
    const [profile] = await getDb()
      .select()
      .from(userProfiles)
      .where(eq(userProfiles.userId, userId))
      .limit(1);
    if (!full) throw new AppError("Анкета недоступна.", { status: 404 });
    liked = await characterLikesBack({
      name: full.name,
      interests: full.interests,
      persona: full.persona,
      userName: profile?.displayName || "Илья",
      userBio: profile?.bio || "",
      userInterests: profile?.interests ?? [],
    });
  }

  let matchId: string | undefined;
  await getDb().transaction(async (tx) => {
    await tx
      .insert(swipes)
      .values({ userId, characterId: input.characterId, direction: input.direction });
    if (!liked) return;
    const [created] = await tx
      .insert(matches)
      .values({ userId, characterId: input.characterId })
      .returning({ id: matches.id });
    matchId = created?.id;
  });
  if (matchId) await enqueueFirstMessage(matchId);
  return { ok: true as const, matched: Boolean(matchId), matchId };
}
