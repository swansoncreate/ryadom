import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "../../db/client";
import { characterPhotos, characters, swipes } from "../../db/schema";
import { CITIES, INTERESTS, labelOf, type SwipeDirection } from "../../domain/attributes";
import { SINGLE_USER_ID } from "../../domain/user";
import { AppError } from "../errors";

export type DeckCard = {
  id: string;
  name: string;
  age: number;
  city: string;
  job: string;
  interests: { code: string; label: string }[];
  photos: { id: string; url: string }[];
};

export async function loadDeck(userId = SINGLE_USER_ID): Promise<DeckCard[]> {
  const rows = await getDb()
    .select()
    .from(characters)
    .where(
      and(
        eq(characters.status, "ready"),
        sql`not exists (select 1 from ${swipes} where ${swipes.userId} = ${userId} and ${swipes.characterId} = ${characters.id})`,
      ),
    )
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
    interests: row.interests.map((code) => ({ code, label: labelOf(INTERESTS, code) })),
    photos: byCharacter.get(row.id) ?? [],
  }));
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
  await getDb()
    .insert(swipes)
    .values({ userId, characterId: input.characterId, direction: input.direction })
    .onConflictDoNothing();
  return { ok: true as const, matched: false };
}
