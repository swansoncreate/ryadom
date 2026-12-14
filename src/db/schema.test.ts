import { afterAll, describe, expect, it } from "vitest";
import postgres from "postgres";
import { migrateAndSeed } from "./migrate";

const databaseUrl = process.env.DATABASE_URL;
const describeDb = databaseUrl ? describe : describe.skip;

describeDb("schema", () => {
  const sql = postgres(databaseUrl!, { max: 1 });

  afterAll(async () => {
    await sql.end({ timeout: 5 });
  });

  it("migrates, seeds the single user and the default style, and enforces the age check", async () => {
    await migrateAndSeed(databaseUrl!);

    const users = await sql<{ id: string }[]>`select id from users`;
    expect(users).toHaveLength(1);

    const styles = await sql<{ text: string; is_active: boolean; is_default: boolean }[]>`
      select text, is_active, is_default from style_prompt_versions
    `;
    expect(styles.filter((row) => row.is_active)).toHaveLength(1);
    expect(styles.some((row) => row.is_default)).toBe(true);

    const profile = await sql<{ display_name: string }[]>`select display_name from user_profiles`;
    expect(profile[0]?.display_name).toBe("Илья");

    await expect(sql`
      insert into characters (
        age, height_cm, body_type, hair_color, hair_length, eye_color, look, clothing_style, city, appearance_hash, seed
      ) values (
        17, 170, 'slim', 'brown', 'medium', 'brown', 'slavic', 'casual', 'moscow', 'test-underage', 1
      )
    `).rejects.toThrow(/characters_age_check/);

    await expect(sql`
      insert into characters (
        age, height_cm, body_type, hair_color, hair_length, eye_color, look, clothing_style, city, appearance_hash, seed
      ) values (
        46, 170, 'slim', 'brown', 'medium', 'brown', 'slavic', 'casual', 'moscow', 'test-overage', 1
      )
    `).rejects.toThrow(/characters_age_check/);

    const inserted = await sql<{ id: string }[]>`
      insert into characters (
        age, height_cm, body_type, hair_color, hair_length, eye_color, look, clothing_style, city, appearance_hash, seed
      ) values (
        27, 172, 'slim', 'dark_brown', 'medium', 'green', 'slavic', 'casual', 'saint_petersburg', 'test-mira', 7
      )
      returning id
    `;
    const characterId = inserted[0]!.id;

    await expect(sql`
      insert into characters (
        age, height_cm, body_type, hair_color, hair_length, eye_color, look, clothing_style, city, appearance_hash, seed
      ) values (
        27, 172, 'slim', 'dark_brown', 'medium', 'green', 'slavic', 'casual', 'moscow', 'test-mira', 8
      )
    `).rejects.toThrow(/appearance_hash/);

    await sql`
      insert into character_photos (character_id, position, is_reference, status)
      values (${characterId}, 1, true, 'pending'), (${characterId}, 2, false, 'pending'), (${characterId}, 3, false, 'pending')
    `;
    await expect(sql`
      insert into character_photos (character_id, position, is_reference)
      values (${characterId}, 4, false)
    `).rejects.toThrow(/character_photos_position_check/);

    await sql`delete from characters where id = ${characterId}`;
  });
});
