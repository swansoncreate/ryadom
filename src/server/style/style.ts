import { eq } from "drizzle-orm";
import { getDb } from "../../db/client";
import { stylePromptVersions } from "../../db/schema";
import { PERSON_PLACEHOLDER, STYLE_PROMPT_LIMIT, personPlaceholderCount } from "../../domain/style";
import { findBanned } from "../../domain/safety";
import { AppError } from "../errors";

export function validateStyleText(text: unknown): string {
  if (typeof text !== "string") throw new AppError("Введите текст стиля.", { status: 400 });
  const trimmed = text.trim();
  if (!trimmed) throw new AppError("Введите текст стиля.", { status: 400 });
  if (trimmed.length > STYLE_PROMPT_LIMIT) {
    throw new AppError(`Стиль длиннее ${STYLE_PROMPT_LIMIT} символов.`, { status: 400 });
  }
  const banned = findBanned(trimmed);
  if (banned) throw new AppError(`В стиле есть недопустимое слово «${banned}».`, { status: 400 });
  if (personPlaceholderCount(trimmed) !== 1) {
    throw new AppError(
      `В стиле должен быть ровно один ${PERSON_PLACEHOLDER}: вместо него подставится описание человека.`,
      { status: 400 },
    );
  }
  return trimmed;
}

export async function activeStyle(): Promise<{ id: string; text: string }> {
  const [row] = await getDb()
    .select({ id: stylePromptVersions.id, text: stylePromptVersions.text })
    .from(stylePromptVersions)
    .where(eq(stylePromptVersions.isActive, true))
    .limit(1);
  if (!row) throw new AppError("Нет активного стиля фото.", { status: 500 });
  return row;
}

export async function listStyles() {
  const versions = await getDb()
    .select({
      id: stylePromptVersions.id,
      text: stylePromptVersions.text,
      isActive: stylePromptVersions.isActive,
      isDefault: stylePromptVersions.isDefault,
      createdAt: stylePromptVersions.createdAt,
    })
    .from(stylePromptVersions)
    .orderBy(stylePromptVersions.createdAt);
  const active = versions.find((version) => version.isActive) ?? null;
  return { active, versions, limit: STYLE_PROMPT_LIMIT };
}

export async function saveStyle(text: unknown) {
  const clean = validateStyleText(text);
  return getDb().transaction(async (tx) => {
    await tx
      .update(stylePromptVersions)
      .set({ isActive: false })
      .where(eq(stylePromptVersions.isActive, true));
    const [created] = await tx
      .insert(stylePromptVersions)
      .values({ text: clean, isActive: true, isDefault: false })
      .returning({ id: stylePromptVersions.id, text: stylePromptVersions.text });
    if (!created) throw new AppError("Не удалось сохранить стиль.", { status: 500 });
    return created;
  });
}

export async function activateStyle(id: string) {
  return getDb().transaction(async (tx) => {
    const [existing] = await tx
      .select({ id: stylePromptVersions.id })
      .from(stylePromptVersions)
      .where(eq(stylePromptVersions.id, id))
      .limit(1);
    if (!existing) throw new AppError("Такой версии стиля нет.", { status: 404 });
    await tx
      .update(stylePromptVersions)
      .set({ isActive: false })
      .where(eq(stylePromptVersions.isActive, true));
    await tx
      .update(stylePromptVersions)
      .set({ isActive: true })
      .where(eq(stylePromptVersions.id, id));
    return { id };
  });
}

export async function resetStyle() {
  const [factory] = await getDb()
    .select({ id: stylePromptVersions.id })
    .from(stylePromptVersions)
    .where(eq(stylePromptVersions.isDefault, true))
    .limit(1);
  if (!factory) throw new AppError("Стандартный стиль не найден.", { status: 500 });
  return activateStyle(factory.id);
}
