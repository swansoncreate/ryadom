/**
 * Catalog of character attributes. Codes are stored in Postgres and checked there.
 * `prompt` is the English phrase used in image prompts. `label` is the Russian UI text.
 * `weight` is used when a filter leaves the attribute open, so the pool stays varied.
 */

export const AGE_MIN = 18;
export const AGE_MAX = 45;
export const HEIGHT_MIN = 145;
export const HEIGHT_MAX = 205;

export type AttributeOption = {
  code: string;
  label: string;
  prompt: string;
  weight: number;
};

export const BODY_TYPES = [
  { code: "slim", label: "Стройное", prompt: "slim build", weight: 28 },
  { code: "athletic", label: "Спортивное", prompt: "athletic build", weight: 22 },
  { code: "average", label: "Обычное", prompt: "average build", weight: 32 },
  { code: "curvy", label: "Пышное", prompt: "curvy build", weight: 18 },
] as const satisfies readonly AttributeOption[];

export const HAIR_COLORS = [
  { code: "black", label: "Чёрные", prompt: "black hair", weight: 8 },
  { code: "dark_brown", label: "Тёмно-русые", prompt: "dark brown hair", weight: 22 },
  { code: "brown", label: "Русые", prompt: "brown hair", weight: 22 },
  { code: "light_brown", label: "Светло-русые", prompt: "light brown hair", weight: 16 },
  { code: "blonde", label: "Светлые", prompt: "blonde hair", weight: 16 },
  { code: "red", label: "Рыжие", prompt: "red hair", weight: 8 },
  { code: "gray", label: "Седые", prompt: "gray hair", weight: 4 },
  { code: "dyed", label: "Окрашенные", prompt: "dyed hair in one everyday color", weight: 4 },
] as const satisfies readonly AttributeOption[];

export const HAIR_LENGTHS = [
  { code: "short", label: "Короткие", prompt: "short", weight: 22 },
  { code: "medium", label: "Средние", prompt: "shoulder-length", weight: 48 },
  { code: "long", label: "Длинные", prompt: "long", weight: 30 },
] as const satisfies readonly AttributeOption[];

export const EYE_COLORS = [
  { code: "brown", label: "Карие", prompt: "brown eyes", weight: 45 },
  { code: "blue", label: "Голубые", prompt: "blue eyes", weight: 18 },
  { code: "green", label: "Зелёные", prompt: "green eyes", weight: 14 },
  { code: "gray", label: "Серые", prompt: "gray eyes", weight: 10 },
  { code: "hazel", label: "Ореховые", prompt: "hazel eyes", weight: 13 },
] as const satisfies readonly AttributeOption[];

export const LOOKS = [
  { code: "slavic", label: "Славянская", prompt: "Slavic appearance", weight: 28 },
  { code: "european", label: "Европейская", prompt: "European appearance", weight: 18 },
  {
    code: "caucasian_region",
    label: "Кавказская",
    prompt: "appearance from the Caucasus region",
    weight: 8,
  },
  {
    code: "central_asian",
    label: "Центральноазиатская",
    prompt: "Central Asian appearance",
    weight: 8,
  },
  { code: "east_asian", label: "Восточноазиатская", prompt: "East Asian appearance", weight: 8 },
  { code: "south_asian", label: "Южноазиатская", prompt: "South Asian appearance", weight: 6 },
  {
    code: "middle_eastern",
    label: "Ближневосточная",
    prompt: "Middle Eastern appearance",
    weight: 6,
  },
  { code: "african", label: "Африканская", prompt: "African appearance", weight: 6 },
  {
    code: "latin_american",
    label: "Латиноамериканская",
    prompt: "Latin American appearance",
    weight: 6,
  },
  { code: "mixed", label: "Смешанная", prompt: "mixed appearance", weight: 6 },
] as const satisfies readonly AttributeOption[];

export const CLOTHING_STYLES = [
  { code: "casual", label: "Повседневный", prompt: "casual", weight: 22 },
  { code: "sporty", label: "Спортивный", prompt: "sporty", weight: 10 },
  { code: "classic", label: "Классический", prompt: "classic", weight: 12 },
  { code: "business", label: "Деловой", prompt: "business", weight: 10 },
  { code: "streetwear", label: "Уличный", prompt: "streetwear", weight: 12 },
  { code: "boho", label: "Бохо", prompt: "boho", weight: 8 },
  { code: "minimal", label: "Минимализм", prompt: "minimal", weight: 10 },
  { code: "vintage", label: "Винтаж", prompt: "vintage", weight: 8 },
  { code: "elegant", label: "Элегантный", prompt: "elegant", weight: 8 },
] as const satisfies readonly AttributeOption[];

export const CITIES = [
  { code: "moscow", label: "Москва", prompt: "Moscow", weight: 22 },
  { code: "saint_petersburg", label: "Санкт-Петербург", prompt: "Saint Petersburg", weight: 18 },
  { code: "kazan", label: "Казань", prompt: "Kazan", weight: 8 },
  { code: "novosibirsk", label: "Новосибирск", prompt: "Novosibirsk", weight: 6 },
  { code: "yekaterinburg", label: "Екатеринбург", prompt: "Yekaterinburg", weight: 6 },
  { code: "nizhny_novgorod", label: "Нижний Новгород", prompt: "Nizhny Novgorod", weight: 5 },
  { code: "krasnodar", label: "Краснодар", prompt: "Krasnodar", weight: 6 },
  { code: "sochi", label: "Сочи", prompt: "Sochi", weight: 5 },
  { code: "kaliningrad", label: "Калининград", prompt: "Kaliningrad", weight: 4 },
  { code: "vladivostok", label: "Владивосток", prompt: "Vladivostok", weight: 4 },
  { code: "samara", label: "Самара", prompt: "Samara", weight: 4 },
  { code: "rostov_on_don", label: "Ростов-на-Дону", prompt: "Rostov-on-Don", weight: 4 },
  { code: "voronezh", label: "Воронеж", prompt: "Voronezh", weight: 3 },
  { code: "perm", label: "Пермь", prompt: "Perm", weight: 3 },
  { code: "ufa", label: "Уфа", prompt: "Ufa", weight: 2 },
] as const satisfies readonly AttributeOption[];

export const INTERESTS = [
  { code: "cinema", label: "Кино" },
  { code: "coffee", label: "Кофе" },
  { code: "cycling", label: "Велопрогулки" },
  { code: "vinyl", label: "Винил" },
  { code: "books", label: "Книги" },
  { code: "travel", label: "Путешествия" },
  { code: "cooking", label: "Готовка" },
  { code: "yoga", label: "Йога" },
  { code: "running", label: "Бег" },
  { code: "museums", label: "Музеи" },
  { code: "theatre", label: "Театр" },
  { code: "photography", label: "Фотография" },
  { code: "music", label: "Музыка" },
  { code: "board_games", label: "Настольные игры" },
  { code: "mountains", label: "Горы" },
  { code: "swimming", label: "Плавание" },
  { code: "drawing", label: "Рисование" },
  { code: "plants", label: "Растения" },
  { code: "architecture", label: "Архитектура" },
  { code: "dancing", label: "Танцы" },
  { code: "markets", label: "Рынки" },
  { code: "breakfasts", label: "Завтраки" },
  { code: "cats", label: "Кошки" },
  { code: "dogs", label: "Собаки" },
  { code: "exhibitions", label: "Выставки" },
  { code: "podcasts", label: "Подкасты" },
] as const;

export const TRAITS = [
  { code: "calm", label: "Спокойная" },
  { code: "curious", label: "Любопытная" },
  { code: "direct", label: "Прямолинейная" },
  { code: "warm", label: "Тёплая" },
  { code: "wry", label: "Ироничная" },
  { code: "attentive", label: "Внимательная" },
  { code: "independent", label: "Независимая" },
  { code: "dreamy", label: "Мечтательная" },
  { code: "composed", label: "Собранная" },
  { code: "open", label: "Открытая" },
  { code: "gentle", label: "Мягкая" },
  { code: "decisive", label: "Решительная" },
] as const;

export const CHARACTER_STATUSES = ["generating", "ready", "failed", "hidden"] as const;
export const PHOTO_STATUSES = ["pending", "ready", "failed"] as const;
export const PHOTO_COUNT = 3;
export const JOB_KINDS = ["batch", "profile", "photo", "preview", "chat_reply"] as const;
export const JOB_STATUSES = ["queued", "running", "done", "failed"] as const;
export const SWIPE_DIRECTIONS = ["pass", "like"] as const;
export const MESSAGE_ROLES = ["user", "character"] as const;

export type BodyType = (typeof BODY_TYPES)[number]["code"];
export type HairColor = (typeof HAIR_COLORS)[number]["code"];
export type HairLength = (typeof HAIR_LENGTHS)[number]["code"];
export type EyeColor = (typeof EYE_COLORS)[number]["code"];
export type Look = (typeof LOOKS)[number]["code"];
export type ClothingStyle = (typeof CLOTHING_STYLES)[number]["code"];
export type CityCode = (typeof CITIES)[number]["code"];
export type InterestCode = (typeof INTERESTS)[number]["code"];
export type TraitCode = (typeof TRAITS)[number]["code"];
export type CharacterStatus = (typeof CHARACTER_STATUSES)[number];
export type PhotoStatus = (typeof PHOTO_STATUSES)[number];
export type JobKind = (typeof JOB_KINDS)[number];
export type JobStatus = (typeof JOB_STATUSES)[number];
export type SwipeDirection = (typeof SWIPE_DIRECTIONS)[number];
export type MessageRole = (typeof MESSAGE_ROLES)[number];

export function codesOf(items: readonly { code: string }[]): string[] {
  return items.map((item) => item.code);
}

export function labelOf(items: readonly { code: string; label: string }[], code: string): string {
  return items.find((item) => item.code === code)?.label ?? code;
}

export function promptOf(items: readonly { code: string; prompt: string }[], code: string): string {
  return items.find((item) => item.code === code)?.prompt ?? code;
}
