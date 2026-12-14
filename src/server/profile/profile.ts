import { eq } from "drizzle-orm";
import { getDb } from "../../db/client";
import { userProfiles } from "../../db/schema";
import { CITIES, INTERESTS, codesOf } from "../../domain/attributes";
import { SINGLE_USER_ID } from "../../domain/user";
import { AppError } from "../errors";

const interestCodes = new Set(codesOf(INTERESTS));
const cityCodes = new Set(codesOf(CITIES));

export async function readProfile(userId = SINGLE_USER_ID) {
  const [row] = await getDb()
    .select()
    .from(userProfiles)
    .where(eq(userProfiles.userId, userId))
    .limit(1);
  return {
    displayName: row?.displayName ?? "Илья",
    bio: row?.bio ?? "",
    city: row?.city ?? "",
    interests: row?.interests ?? [],
    cities: CITIES.map((city) => ({ code: city.code, label: city.label })),
    interestOptions: INTERESTS.map((item) => ({ code: item.code, label: item.label })),
  };
}

export async function saveProfile(
  input: { displayName?: unknown; bio?: unknown; city?: unknown; interests?: unknown },
  userId = SINGLE_USER_ID,
) {
  const displayName = typeof input.displayName === "string" ? input.displayName.trim() : "";
  if (displayName.length < 1 || displayName.length > 40) {
    throw new AppError("Имя должно быть от 1 до 40 символов.", { status: 400 });
  }
  const bio = typeof input.bio === "string" ? input.bio.trim().slice(0, 500) : "";
  const city = typeof input.city === "string" && input.city ? input.city : null;
  if (city && !cityCodes.has(city)) throw new AppError("Неизвестный город.", { status: 400 });
  const interests = Array.isArray(input.interests)
    ? [
        ...new Set(
          input.interests.filter(
            (item): item is string => typeof item === "string" && interestCodes.has(item),
          ),
        ),
      ].slice(0, 8)
    : [];
  await getDb()
    .insert(userProfiles)
    .values({ userId, displayName, bio, city, interests, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: userProfiles.userId,
      set: { displayName, bio, city, interests, updatedAt: new Date() },
    });
  return readProfile(userId);
}
