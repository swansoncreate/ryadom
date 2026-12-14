import { and, eq } from "drizzle-orm";
import { getDb } from "../../db/client";
import { characterPhotos, characters, generationJobs, stylePreviews } from "../../db/schema";
import { CITIES, LOOKS, labelOf, type ClothingStyle } from "../../domain/attributes";
import { filterKey, normalizeFilters } from "../../domain/filters";
import { composePhotoPrompt, outfitFor, poseFor, sceneFor } from "../../domain/photo-prompt";
import { parseProfile, profilePrompt } from "../../domain/profile-text";
import { SAFETY_SUFFIX } from "../../domain/safety";
import { appearanceHash, sampleUnique, type SampledAttributes } from "../../domain/sampler";
import { AppError, isAppError } from "../errors";
import { enqueueJob, type JobRecord } from "../jobs/store";
import { registerJobHandler } from "../jobs/worker";
import { abandonCharacter } from "./stop";
import { readImage, saveImage } from "../media/store";
import { activeStyle, validateStyleText } from "../style/style";
import { getXaiClient } from "../xai/client";
import { DEFAULT_IMAGE_MODEL } from "../xai/client";

const PREVIEW_ATTRIBUTES: SampledAttributes = {
  age: 27,
  heightCm: 172,
  bodyType: "slim",
  hairColor: "dark_brown",
  hairLength: "medium",
  eyeColor: "green",
  look: "slavic",
  clothingStyle: "casual",
  city: "saint_petersburg",
};

export function registerGenerationHandlers() {
  registerJobHandler("batch", runBatch);
  registerJobHandler("profile", runProfile);
  registerJobHandler("photo", runPhoto);
  registerJobHandler("preview", runPreview);
}

async function runBatch(job: JobRecord) {
  const payload = asRecord(job.payload);
  const count = clampCount(payload.count);
  const filters = normalizeFilters(payload.filters);
  const key = job.filterKey || filterKey(filters);
  const taken = new Set(
    (await getDb().select({ hash: characters.appearanceHash }).from(characters)).map(
      (row) => row.hash,
    ),
  );
  for (let index = 0; index < count; index += 1) {
    const seed = Date.now() + index * 997 + job.id.length;
    const attributes = sampleUnique(filters, seed, taken);
    const hash = appearanceHash(attributes);
    taken.add(hash);
    await getDb().transaction(async (tx) => {
      const [character] = await tx
        .insert(characters)
        .values({
          status: "generating",
          ...attributes,
          appearanceHash: hash,
          seed,
          filterKey: key,
        })
        .returning({ id: characters.id });
      if (!character) throw new AppError("Не удалось создать анкету.", { status: 500 });
      await tx.insert(characterPhotos).values(
        [1, 2, 3].map((position) => ({
          characterId: character.id,
          position,
          isReference: position === 1,
          status: "pending" as const,
        })),
      );
      await enqueueJob(
        {
          kind: "profile",
          payload: { characterId: character.id, interests: filters.interests ?? [] },
          maxAttempts: 2,
        },
        tx,
      );
    });
  }
}

async function runProfile(job: JobRecord) {
  const characterId = stringField(job.payload, "characterId");
  const [character] = await getDb()
    .select()
    .from(characters)
    .where(eq(characters.id, characterId))
    .limit(1);
  if (!character) throw new AppError("Анкета не найдена.", { status: 404, retryable: false });
  const required = Array.isArray(asRecord(job.payload).interests)
    ? (asRecord(job.payload).interests as unknown[]).filter(
        (item): item is string => typeof item === "string",
      )
    : [];
  const prompt = profilePrompt({
    age: character.age,
    cityLabel: labelOf(CITIES, character.city),
    lookLabel: labelOf(LOOKS, character.look),
    interestsHint: required,
  });
  try {
    const text = await getXaiClient().complete({
      messages: [
        { role: "system", content: "You write safe, everyday dating profiles. JSON only." },
        { role: "user", content: prompt },
      ],
      temperature: 0.8,
      json: true,
    });
    const profile = parseProfile(text, required);
    await getDb()
      .update(characters)
      .set({
        name: profile.name,
        bio: profile.bio,
        job: profile.job,
        interests: profile.interests,
        traits: profile.traits,
        persona: profile.persona,
        speechStyle: profile.speechStyle,
        promptAnswers: profile.promptAnswers,
      })
      .where(eq(characters.id, characterId));
    await enqueueJob({ kind: "photo", payload: { characterId, position: 1 }, maxAttempts: 2 });
  } catch (error) {
    const wrapped =
      error instanceof AppError
        ? error
        : new AppError(error instanceof Error ? error.message : "Анкета не прошла проверку.", {
            retryable: true,
          });
    if (terminal(wrapped, job)) await abandonCharacter(characterId);
    throw wrapped;
  }
}

async function runPhoto(job: JobRecord) {
  const characterId = stringField(job.payload, "characterId");
  const position = numberField(job.payload, "position");
  if (position < 1 || position > 3)
    throw new AppError("Неверный номер фото.", { status: 400, retryable: false });
  const [character] = await getDb()
    .select()
    .from(characters)
    .where(eq(characters.id, characterId))
    .limit(1);
  if (!character) throw new AppError("Анкета не найдена.", { status: 404, retryable: false });
  const style = await activeStyle();
  const attributes = toAttributes(character);
  const outfit = outfitFor(attributes.clothingStyle, character.seed + position);
  const prompt = composePhotoPrompt({
    style: style.text,
    position: position as 1 | 2 | 3,
    attributes,
    outfit,
    scene: sceneFor(position as 1 | 2 | 3, character.seed),
    pose: poseFor(position as 1 | 2 | 3, character.seed),
  });
  if (
    !prompt.endsWith(SAFETY_SUFFIX) ||
    prompt.indexOf(SAFETY_SUFFIX) !== prompt.lastIndexOf(SAFETY_SUFFIX)
  ) {
    throw new AppError("Защитная строка фото собрана неверно.", {
      retryable: false,
      kind: "config",
    });
  }
  try {
    const client = getXaiClient();
    const image =
      position === 1
        ? await client.generateImage({ prompt, aspectRatio: "3:4" })
        : await client.editImage({
            prompt,
            reference: await referenceBytes(characterId),
            mediaType: "image/jpeg",
            aspectRatio: "3:4",
          });
    const saved = await saveImage(`characters/${characterId}/${position}.jpg`, image.bytes);
    await getDb()
      .update(characterPhotos)
      .set({
        status: "ready",
        filePath: saved.filePath,
        thumbPath: saved.thumbPath,
        prompt,
        styleVersionId: style.id,
        model: process.env.XAI_IMAGE_MODEL || DEFAULT_IMAGE_MODEL,
        isReference: position === 1,
      })
      .where(
        and(eq(characterPhotos.characterId, characterId), eq(characterPhotos.position, position)),
      );
    if (position === 1) {
      await markCharacter(characterId, "ready");
      await enqueueJob({ kind: "photo", payload: { characterId, position: 2 }, maxAttempts: 2 });
      await enqueueJob({ kind: "photo", payload: { characterId, position: 3 }, maxAttempts: 2 });
    }
  } catch (error) {
    if (terminal(error, job)) {
      await getDb()
        .update(characterPhotos)
        .set({ status: "failed", prompt })
        .where(
          and(eq(characterPhotos.characterId, characterId), eq(characterPhotos.position, position)),
        );
      if (position === 1) await abandonCharacter(characterId);
    }
    throw error;
  }
}

async function runPreview(job: JobRecord) {
  const text = validateStyleText(stringField(job.payload, "text"));
  const outfit = outfitFor("casual", 1);
  const prompts = [1, 2].map((position) =>
    composePhotoPrompt({
      style: text,
      position: position as 1 | 2,
      attributes: PREVIEW_ATTRIBUTES,
      outfit,
      scene: sceneFor(position as 1 | 2, 1),
      pose: poseFor(position as 1 | 2, 1),
    }),
  );
  const client = getXaiClient();
  const first = await client.generateImage({ prompt: prompts[0]!, aspectRatio: "3:4" });
  const [firstRow] = await insertPreview(prompts[0]!, first.bytes);
  const second = await client.editImage({
    prompt: prompts[1]!,
    reference: first.bytes,
    mediaType: "image/jpeg",
    aspectRatio: "3:4",
  });
  const [secondRow] = await insertPreview(prompts[1]!, second.bytes);
  await getDb()
    .update(generationJobs)
    .set({ payload: { text, previewIds: [firstRow?.id, secondRow?.id].filter(Boolean) } })
    .where(eq(generationJobs.id, job.id));
}

async function insertPreview(prompt: string, bytes: Uint8Array) {
  const [row] = await getDb()
    .insert(stylePreviews)
    .values({ prompt, status: "pending" })
    .returning({ id: stylePreviews.id });
  if (!row) throw new AppError("Не удалось сохранить предпросмотр.", { status: 500 });
  const saved = await saveImage(`previews/${row.id}.jpg`, bytes);
  await getDb()
    .update(stylePreviews)
    .set({ status: "ready", filePath: saved.filePath })
    .where(eq(stylePreviews.id, row.id));
  return [row];
}

async function referenceBytes(characterId: string): Promise<Uint8Array> {
  const [photo] = await getDb()
    .select({ filePath: characterPhotos.filePath })
    .from(characterPhotos)
    .where(and(eq(characterPhotos.characterId, characterId), eq(characterPhotos.position, 1)))
    .limit(1);
  if (!photo?.filePath)
    throw new AppError("Нет первого фото для продолжения съёмки.", { retryable: false });
  return readImage(photo.filePath);
}

function toAttributes(row: {
  age: number;
  heightCm: number;
  bodyType: string;
  hairColor: string;
  hairLength: string;
  eyeColor: string;
  look: string;
  clothingStyle: string;
  city: string;
}): SampledAttributes {
  return {
    age: row.age,
    heightCm: row.heightCm,
    bodyType: row.bodyType as SampledAttributes["bodyType"],
    hairColor: row.hairColor as SampledAttributes["hairColor"],
    hairLength: row.hairLength as SampledAttributes["hairLength"],
    eyeColor: row.eyeColor as SampledAttributes["eyeColor"],
    look: row.look as SampledAttributes["look"],
    clothingStyle: row.clothingStyle as ClothingStyle,
    city: row.city as SampledAttributes["city"],
  };
}

async function markCharacter(id: string, status: "ready" | "failed") {
  await getDb().update(characters).set({ status }).where(eq(characters.id, id));
}

function terminal(error: unknown, job: JobRecord): boolean {
  if (isAppError(error) && !error.retryable) return true;
  return job.attempts >= job.maxAttempts;
}

function clampCount(value: unknown): number {
  const count = typeof value === "number" && Number.isFinite(value) ? Math.round(value) : 6;
  return Math.min(10, Math.max(1, count));
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

function stringField(payload: unknown, key: string): string {
  const value = asRecord(payload)[key];
  if (typeof value !== "string" || !value)
    throw new AppError("Задание собрано неверно.", { retryable: false });
  return value;
}

function numberField(payload: unknown, key: string): number {
  const value = asRecord(payload)[key];
  if (typeof value !== "number" || !Number.isInteger(value)) {
    throw new AppError("Задание собрано неверно.", { retryable: false });
  }
  return value;
}
