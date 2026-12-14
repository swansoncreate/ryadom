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
import type { SampledAttributes } from "./sampler";

const PROMPT_LIMIT = 1800;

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
    "streetwear, denim jacket and wide trousers",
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

const SCENES: Record<1 | 2 | 3, readonly string[]> = {
  1: [
    "a cozy city cafe by the window, afternoon",
    "a quiet bookstore aisle, warm indoor light",
    "a tree-lined street, late afternoon",
  ],
  2: [
    "a city sidewalk, full figure visible, soft daylight",
    "a park path, full figure visible, overcast daylight",
    "outside a museum entrance, full figure visible",
  ],
  3: [
    "a kitchen table with a cup of coffee, morning",
    "a bicycle parked beside her on a quiet street",
    "a bench in a small city square, evening light",
  ],
};

const POSES: Record<1 | 2 | 3, readonly string[]> = {
  1: [
    "waist-up portrait, relaxed natural smile, looking at the camera",
    "waist-up portrait, calm expression, looking at the camera",
  ],
  2: [
    "full-length framing, standing naturally, clothes and height visible, looking at the camera",
    "full-length framing, walking slowly, clothes and height visible",
  ],
  3: [
    "three-quarter view, seated, hands around a cup, looking slightly aside",
    "standing at a slight angle, relaxed posture, looking at the camera",
  ],
};

export function outfitFor(style: ClothingStyle, seed: number): string {
  return OUTFITS[style][Math.abs(seed) % OUTFITS[style].length]!;
}

export function sceneFor(position: 1 | 2 | 3, seed: number): string {
  return SCENES[position][Math.abs(seed) % SCENES[position].length]!;
}

export function poseFor(position: 1 | 2 | 3, seed: number): string {
  return POSES[position][Math.abs(seed + position) % POSES[position].length]!;
}

export function composePhotoPrompt(input: {
  style: string;
  position: 1 | 2 | 3;
  attributes: SampledAttributes;
  outfit: string;
  scene: string;
  pose: string;
}): string {
  const style = withoutSafetySuffix(input.style);
  const safety = SAFETY_SUFFIX;
  if (input.position === 1) {
    const appearance = appearanceSentence(input.attributes);
    const required = [style, appearance, `Outfit: ${input.outfit}.`, safety];
    return fit(required, [`Scene: ${input.scene}.`, `Pose/framing: ${input.pose}.`]);
  }
  const required = [
    style,
    "Same person.",
    `Outfit: ${input.outfit}.`,
    "The reference image is this person: keep the same face, skin tone and hair.",
    safety,
  ];
  return fit(required, [`New scene: ${input.scene}.`, `Pose/framing: ${input.pose}.`]);
}

function appearanceSentence(attributes: SampledAttributes): string {
  const color = promptOf(HAIR_COLORS, attributes.hairColor).replace(/ hair$/, "");
  const length = promptOf(HAIR_LENGTHS, attributes.hairLength);
  const hair = `${capitalize(length)} ${color} hair`;
  return [
    `A ${attributes.age}-year-old woman.`,
    `About ${attributes.heightCm} cm tall, ${promptOf(BODY_TYPES, attributes.bodyType)}.`,
    `${hair}, ${promptOf(EYE_COLORS, attributes.eyeColor)}.`,
    `${capitalize(promptOf(LOOKS, attributes.look))}.`,
  ].join(" ");
}

function fit(required: string[], optional: string[]): string {
  const kept = [...optional];
  while (
    join([...required.slice(0, -1), ...kept, required[required.length - 1]!]).length >
      PROMPT_LIMIT &&
    kept.length > 0
  ) {
    kept.shift();
  }
  return join([...required.slice(0, -1), ...kept, required[required.length - 1]!]);
}

function join(parts: string[]): string {
  return parts
    .map((part) => part.trim())
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

function capitalize(text: string): string {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}
