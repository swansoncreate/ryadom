import {
  promptOf,
  BODY_TYPES,
  EYE_COLORS,
  HAIR_COLORS,
  HAIR_LENGTHS,
  LOOKS,
  type ClothingStyle,
} from "./attributes";
import { SAFETY_SUFFIX, withoutSafetySuffix } from "./safety";
import { PERSON_PLACEHOLDER, personPlaceholderCount } from "./style";
import type { SampledAttributes } from "./sampler";

const OUTFITS: Record<ClothingStyle, readonly string[]> = {
  casual: [
    "casual, cream knit sweater and blue jeans",
    "casual, white shirt and dark trousers",
    "casual, navy cardigan and straight jeans",
  ],
  sporty: [
    "sporty, zip-up track jacket and loose running trousers",
    "sporty, plain sweatshirt and joggers",
  ],
  classic: ["classic, trench coat over a midi dress", "classic, blouse and tailored trousers"],
  business: ["business, wool blazer and matching trousers", "business, knit top and a long skirt"],
  streetwear: [
    "streetwear, oversized jacket, t-shirt and loose jeans",
    "streetwear, a denim jacket and wide trousers",
  ],
  boho: ["boho, long printed dress and a light cardigan", "boho, loose blouse and a midi skirt"],
  minimal: [
    "minimal, black turtleneck and straight trousers",
    "minimal, grey coat and simple trousers",
  ],
  vintage: [
    "vintage, high-waist trousers and a tucked blouse",
    "vintage, wool coat and a midi skirt",
  ],
  elegant: ["elegant, long coat over a simple dress", "elegant, silk blouse and wide trousers"],
};

/** Appended to photos 2 and 3. Photo 1 is the reference those edits keep. */
export const IDENTITY_LINE =
  "Same person as the reference image: keep the face, skin tone and hair.";

/** Fixed character used by the style page to show the finished prompt. */
export const SAMPLE_ATTRIBUTES: SampledAttributes = {
  age: 23,
  heightCm: 183,
  bodyType: "slim",
  hairColor: "brown",
  hairLength: "long",
  eyeColor: "hazel",
  look: "caucasian_region",
  clothingStyle: "streetwear",
  city: "moscow",
};

export function outfitFor(style: ClothingStyle, seed: number): string {
  return OUTFITS[style][Math.abs(seed) % OUTFITS[style].length]!;
}

export function personDescription(attributes: SampledAttributes, outfit: string): string {
  const color = promptOf(HAIR_COLORS, attributes.hairColor).replace(/ hair$/, "");
  const length = promptOf(HAIR_LENGTHS, attributes.hairLength);
  const comma = outfit.indexOf(",");
  const clothes = (comma === -1 ? outfit : outfit.slice(comma + 1)).trim();
  return [
    `a ${attributes.age}-year-old woman`,
    `about ${attributes.heightCm} cm tall`,
    promptOf(BODY_TYPES, attributes.bodyType),
    `${length} ${color} hair`,
    promptOf(EYE_COLORS, attributes.eyeColor),
    promptOf(LOOKS, attributes.look),
    `wearing ${clothes}`,
  ].join(", ");
}

/**
 * One template for every photo. `{person}` is replaced when it appears once.
 * An older style with no placeholder keeps working: the description follows the style text.
 */
export function composePhotoPrompt(input: {
  style: string;
  position: 1 | 2 | 3;
  attributes: SampledAttributes;
  outfit: string;
}): string {
  const person = personDescription(input.attributes, input.outfit);
  const style = applyTemplate(withoutSafetySuffix(input.style), person);
  const parts = [style];
  if (input.position !== 1) parts.push(IDENTITY_LINE);
  parts.push(SAFETY_SUFFIX);
  return join(parts);
}

export function samplePhotoPrompts(style: string): { first: string; second: string } {
  const outfit = outfitFor(SAMPLE_ATTRIBUTES.clothingStyle, 1);
  return {
    first: composePhotoPrompt({
      style,
      position: 1,
      attributes: SAMPLE_ATTRIBUTES,
      outfit,
    }),
    second: composePhotoPrompt({
      style,
      position: 2,
      attributes: SAMPLE_ATTRIBUTES,
      outfit,
    }),
  };
}

function applyTemplate(style: string, person: string): string {
  if (personPlaceholderCount(style) === 1) return style.replace(PERSON_PLACEHOLDER, person);
  if (!style) return person;
  return /[.!?]$/.test(style) ? `${style} ${person}` : `${style}, ${person}`;
}

function join(parts: string[]): string {
  return parts
    .map((part) => part.trim())
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}
