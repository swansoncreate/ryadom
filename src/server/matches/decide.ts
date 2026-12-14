import { getXaiClient } from "../xai/client";
import { AppError } from "../errors";

export async function characterLikesBack(input: {
  name: string;
  interests: string[];
  persona: string;
  userName: string;
  userBio: string;
  userInterests: string[];
}): Promise<boolean> {
  const text = await getXaiClient().complete({
    temperature: 0.4,
    json: true,
    messages: [
      {
        role: "system",
        content:
          'Decide if a fictional adult woman wants to keep talking to a person on a friendly dating app. No sexual content. Reply with JSON only: {"like": true} or {"like": false}. Like only when interests overlap or the person\'s bio fits her character. Do not like everyone.',
      },
      { role: "user", content: JSON.stringify(input) },
    ],
  });
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new AppError("Модель не решила, взаимно ли это.", { status: 502, retryable: true });
  }
  const like =
    parsed && typeof parsed === "object" ? (parsed as { like?: unknown }).like : undefined;
  if (typeof like !== "boolean")
    throw new AppError("Модель не решила, взаимно ли это.", { status: 502, retryable: true });
  return like;
}
