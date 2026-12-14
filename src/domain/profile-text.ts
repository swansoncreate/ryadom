import { z } from "zod";
import { INTERESTS, TRAITS, codesOf } from "./attributes";
import { findBanned } from "./safety";

export const PROFILE_QUESTIONS = [
  "Идеальный вечер",
  "О чём можешь говорить часами",
  "Куда бы позвала на первую встречу",
] as const;

const interestCodes = new Set(codesOf(INTERESTS));
const traitCodes = new Set(codesOf(TRAITS));

const answerSchema = z.object({
  question: z.string().optional(),
  answer: z.string().trim().min(2).max(280),
});

const profileSchema = z.object({
  name: z.string().trim().min(2).max(40),
  bio: z.string().trim().min(20).max(400),
  job: z.string().trim().min(2).max(80),
  interests: z.array(z.string()).min(1).max(8),
  traits: z.array(z.string()).min(1).max(6),
  persona: z.string().trim().min(20).max(800),
  speech_style: z.string().trim().min(10).max(300),
  prompt_answers: z.array(answerSchema).min(2).max(3),
});

export type CharacterProfile = {
  name: string;
  bio: string;
  job: string;
  interests: string[];
  traits: string[];
  persona: string;
  speechStyle: string;
  promptAnswers: { question: string; answer: string }[];
};

export function profilePrompt(input: {
  age: number;
  cityLabel: string;
  lookLabel: string;
  interestsHint: string[];
}): string {
  const hint = input.interestsHint.length
    ? `Include at least one of these interest codes: ${input.interestsHint.join(", ")}.`
    : "Choose any fitting interest codes.";
  return [
    "Write a dating profile for one fictional adult woman. Reply with JSON only.",
    "She is kind, ordinary, and fully clothed in everyday life. No sexual content, no flirting about bodies, no intimacy.",
    "All free text is Russian. The name is a feminine first name in Cyrillic that fits the appearance.",
    `Age ${input.age} is fixed; do not change it. City: ${input.cityLabel}. Appearance: ${input.lookLabel}.`,
    `Interest codes, 3 to 5, only from: ${codesOf(INTERESTS).join(", ")}. ${hint}`,
    `Trait codes, 2 to 4, only from: ${codesOf(TRAITS).join(", ")}.`,
    `prompt_answers: 2 or 3 items. Use these questions in order: ${PROFILE_QUESTIONS.join(" | ")}.`,
    "Keys: name, bio, job, interests, traits, persona, speech_style, prompt_answers (each {question, answer}).",
  ].join(" ");
}

export function parseProfile(raw: string, requiredInterests: string[]): CharacterProfile {
  const parsed = profileSchema.safeParse(readJson(raw));
  if (!parsed.success) throw new Error("Анкета не прошла проверку.");
  const interests = normalizeCodes(parsed.data.interests, interestCodes, 3, 5);
  if (requiredInterests.length > 0 && !interests.some((code) => requiredInterests.includes(code))) {
    interests.unshift(requiredInterests[0]!);
  }
  const traits = normalizeCodes(parsed.data.traits, traitCodes, 2, 4);
  if (interests.length < 3 || traits.length < 2) throw new Error("Анкета не прошла проверку.");
  const answers = parsed.data.prompt_answers.map((item, index) => ({
    question: PROFILE_QUESTIONS[index] ?? PROFILE_QUESTIONS[0]!,
    answer: item.answer,
  }));
  const profile: CharacterProfile = {
    name: parsed.data.name,
    bio: parsed.data.bio,
    job: parsed.data.job,
    interests: interests.slice(0, 5),
    traits: traits.slice(0, 4),
    persona: parsed.data.persona,
    speechStyle: parsed.data.speech_style,
    promptAnswers: answers,
  };
  const banned = findBanned(
    [
      profile.name,
      profile.bio,
      profile.job,
      profile.persona,
      profile.speechStyle,
      ...profile.promptAnswers.map((item) => item.answer),
    ].join("\n"),
  );
  if (banned) throw new Error(`Анкета содержит недопустимое слово «${banned}».`);
  return profile;
}

function normalizeCodes(
  values: string[],
  allowed: Set<string>,
  min: number,
  max: number,
): string[] {
  const unique = [...new Set(values.filter((value) => allowed.has(value)))];
  if (unique.length < min) return unique;
  return unique.slice(0, max);
}

function readJson(raw: string): unknown {
  const trimmed = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  return JSON.parse(trimmed);
}
