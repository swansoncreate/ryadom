import { and, asc, desc, eq, sql } from "drizzle-orm";
import { getDb } from "../../db/client";
import {
  characterPhotos,
  characters,
  generationJobs,
  matches,
  messages,
  userProfiles,
} from "../../db/schema";
import { CITIES, INTERESTS, labelOf } from "../../domain/attributes";
import { findBanned } from "../../domain/safety";
import { SINGLE_USER_ID } from "../../domain/user";
import { AppError } from "../errors";
import { enqueueJob, type JobRecord } from "../jobs/store";
import { registerJobHandler } from "../jobs/worker";
import { getXaiClient } from "../xai/client";

export function registerChatHandler() {
  registerJobHandler("chat_reply", runChatReply);
}

export async function sendUserMessage(matchId: string, text: string, userId = SINGLE_USER_ID) {
  const body = text.trim();
  if (!body) throw new AppError("Введите сообщение.", { status: 400 });
  if (body.length > 2000) throw new AppError("Сообщение слишком длинное.", { status: 400 });
  const banned = findBanned(body);
  if (banned) throw new AppError(`Так лучше не писать: «${banned}».`, { status: 400 });
  const match = await requireMatch(matchId, userId);
  const [saved] = await getDb()
    .insert(messages)
    .values({ matchId: match.id, role: "user", body })
    .returning({ id: messages.id });
  await enqueueJob({
    kind: "chat_reply",
    payload: { matchId: match.id, trigger: "reply" },
    maxAttempts: 2,
  });
  return { id: saved?.id };
}

export async function enqueueFirstMessage(matchId: string) {
  await enqueueJob({ kind: "chat_reply", payload: { matchId, trigger: "first" }, maxAttempts: 2 });
}

export async function chatView(matchId: string, userId = SINGLE_USER_ID) {
  const match = await requireMatch(matchId, userId);
  if (!match.openedAt) {
    await getDb().update(matches).set({ openedAt: new Date() }).where(eq(matches.id, match.id));
  }
  const rows = await getDb()
    .select({
      id: messages.id,
      role: messages.role,
      body: messages.body,
      createdAt: messages.createdAt,
    })
    .from(messages)
    .where(eq(messages.matchId, match.id))
    .orderBy(asc(messages.createdAt));
  const typing = await isTyping(match.id);
  return {
    matchId: match.id,
    name: match.name,
    age: match.age,
    city: labelOf(CITIES, match.city),
    photoUrl: await firstPhoto(match.id),
    typing,
    messages: rows.map((row) => ({
      id: row.id,
      role: row.role,
      body: row.body,
      createdAt: row.createdAt.toISOString(),
    })),
  };
}

async function runChatReply(job: JobRecord) {
  const payload =
    job.payload && typeof job.payload === "object"
      ? (job.payload as { matchId?: string; trigger?: string })
      : {};
  if (!payload.matchId) throw new AppError("Задание чата собрано неверно.", { retryable: false });
  const match = await requireMatch(payload.matchId, SINGLE_USER_ID);
  if (payload.trigger === "first") {
    const [existing] = await getDb()
      .select({ id: messages.id })
      .from(messages)
      .where(and(eq(messages.matchId, match.id), eq(messages.role, "character")))
      .limit(1);
    if (existing) return;
  }
  const history = await getDb()
    .select({ role: messages.role, body: messages.body })
    .from(messages)
    .where(eq(messages.matchId, match.id))
    .orderBy(desc(messages.createdAt))
    .limit(12);
  const [profile] = await getDb()
    .select()
    .from(userProfiles)
    .where(eq(userProfiles.userId, SINGLE_USER_ID))
    .limit(1);
  const text = await getXaiClient().complete({
    temperature: 0.8,
    messages: [
      {
        role: "system",
        content: [
          `You are ${match.name}, a fictional adult woman in the dating app Рядом. Speak Russian in short text messages, one to three sentences.`,
          "You are an AI character: say so plainly if asked, and do not pretend to be a real person who can meet offline.",
          "No sexual, explicit, or suggestive content. If the user asks for that, refuse in one short Russian sentence and offer another topic.",
          "No asterisks, no stage directions.",
          `Persona: ${match.persona || "тёплая и спокойная"}.`,
          `Speech: ${match.speechStyle || "коротко и по-человечески"}.`,
          `Interests: ${match.interests.map((code) => labelOf(INTERESTS, code)).join(", ") || "разные"}.`,
          `The user is ${profile?.displayName || "Илья"}. Bio: ${profile?.bio || "не заполнено"}. Interests: ${(profile?.interests ?? []).join(", ") || "не указаны"}.`,
          payload.trigger === "first"
            ? "Write the first message. If their bio mentions a hobby, you may refer to it."
            : "Reply to the latest user message.",
        ].join("\n"),
      },
      ...history.reverse().map((item) => ({
        role: item.role === "user" ? ("user" as const) : ("assistant" as const),
        content: item.body,
      })),
      ...(history.length === 0
        ? [{ role: "user" as const, content: "Напиши первое сообщение." }]
        : []),
    ],
  });
  const banned = findBanned(text);
  if (banned)
    throw new AppError(`Ответ содержит недопустимое слово «${banned}».`, {
      retryable: false,
      kind: "moderation",
    });
  await getDb()
    .insert(messages)
    .values({ matchId: match.id, role: "character", body: text.slice(0, 2000) });
}

async function firstPhoto(matchId: string): Promise<string | null> {
  const [row] = await getDb()
    .select({ id: characterPhotos.id })
    .from(characterPhotos)
    .innerJoin(matches, eq(matches.characterId, characterPhotos.characterId))
    .where(
      and(
        eq(matches.id, matchId),
        eq(characterPhotos.status, "ready"),
        eq(characterPhotos.position, 1),
      ),
    )
    .limit(1);
  return row ? `/api/media/photos/${row.id}` : null;
}

async function isTyping(matchId: string) {
  const [row] = await getDb()
    .select({ id: generationJobs.id })
    .from(generationJobs)
    .where(
      and(
        eq(generationJobs.kind, "chat_reply"),
        sql`${generationJobs.status} in ('queued', 'running')`,
        sql`${generationJobs.payload}->>'matchId' = ${matchId}`,
      ),
    )
    .limit(1);
  return Boolean(row);
}

async function requireMatch(matchId: string, userId: string) {
  const [row] = await getDb()
    .select({
      id: matches.id,
      openedAt: matches.openedAt,
      name: characters.name,
      age: characters.age,
      city: characters.city,
      persona: characters.persona,
      speechStyle: characters.speechStyle,
      interests: characters.interests,
    })
    .from(matches)
    .innerJoin(characters, eq(characters.id, matches.characterId))
    .where(and(eq(matches.id, matchId), eq(matches.userId, userId)))
    .limit(1);
  if (!row) throw new AppError("Диалог не найден.", { status: 404 });
  return row;
}
