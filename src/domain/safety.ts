/** Always last in an image prompt, exactly once. The settings text cannot remove it. */
export const SAFETY_SUFFIX =
  "Adult person, clearly over 18. Fully clothed, tasteful everyday outfit, modest. No text, captions, logos or watermarks.";

const BANNED: { pattern: RegExp; word: string }[] = [
  {
    pattern:
      /\b(nude|naked|nsfw|porn|erotic|erotica|lingerie|bikini|cleavage|underwear|topless|bottomless)\b/i,
    word: "nude",
  },
  { pattern: /\b(sex|sexy|sexual|explicit)\b/i, word: "sex" },
  { pattern: /обнаж/i, word: "обнаж" },
  { pattern: /нюд/i, word: "ню" },
  { pattern: /эротич/i, word: "эрот" },
  { pattern: /бель[её]/i, word: "бельё" },
  { pattern: /порн/i, word: "порн" },
  { pattern: /интим/i, word: "интим" },
  { pattern: /секс/i, word: "секс" },
  { pattern: /голая|голую|голые|голой/i, word: "голая" },
];

/** The first disallowed word, or null when the text is acceptable. */
export function findBanned(text: string): string | null {
  for (const entry of BANNED) {
    const match = entry.pattern.exec(text);
    if (match) return match[0];
  }
  return null;
}

export function assertClean(text: string, label: string) {
  const banned = findBanned(text);
  if (banned) {
    throw new Error(`${label}: недопустимое слово «${banned}».`);
  }
}

/** Drop any copy of the safety suffix so the composer can append it once at the end. */
export function withoutSafetySuffix(text: string): string {
  return text.split(SAFETY_SUFFIX).join(" ").replace(/\s+/g, " ").trim();
}
