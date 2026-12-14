import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { getDb } from "../../db/client";
import { characterPhotos, characters, matches } from "../../db/schema";
import { SINGLE_USER_ID } from "../../domain/user";

export async function listMatches(userId = SINGLE_USER_ID) {
  const rows = await getDb()
    .select({
      id: matches.id,
      name: characters.name,
      age: characters.age,
      characterId: characters.id,
      openedAt: matches.openedAt,
      createdAt: matches.createdAt,
    })
    .from(matches)
    .innerJoin(characters, eq(characters.id, matches.characterId))
    .where(eq(matches.userId, userId))
    .orderBy(desc(matches.createdAt));
  if (rows.length === 0) return [];
  const photos = await getDb()
    .select({ id: characterPhotos.id, characterId: characterPhotos.characterId })
    .from(characterPhotos)
    .where(
      and(
        inArray(
          characterPhotos.characterId,
          rows.map((row) => row.characterId),
        ),
        eq(characterPhotos.status, "ready"),
      ),
    )
    .orderBy(asc(characterPhotos.position));
  const photoByCharacter = new Map<string, string>();
  for (const photo of photos) {
    if (!photoByCharacter.has(photo.characterId)) photoByCharacter.set(photo.characterId, photo.id);
  }
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    age: row.age,
    new: row.openedAt === null,
    photoUrl: photoByCharacter.has(row.characterId)
      ? `/api/media/photos/${photoByCharacter.get(row.characterId)}`
      : null,
  }));
}
