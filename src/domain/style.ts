/** Shared limit for the global photo style. The settings field, the server and the database use this one number. */
export const STYLE_PROMPT_LIMIT = 800;

/** Replaced with the character's age, height, body, hair, eyes, look, and outfit. */
export const PERSON_PLACEHOLDER = "{person}";

export function personPlaceholderCount(text: string): number {
  return text.split(PERSON_PLACEHOLDER).length - 1;
}

export const DEFAULT_STYLE_PROMPT =
  "A vertical, candid, raw full body mirror selfie of {person}, shot on a phone, natural light, grain and imperfections, not studio, not CGI.";
