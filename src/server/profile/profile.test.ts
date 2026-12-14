import { describe, expect, it } from "vitest";
import { closeDb } from "../../db/client";
import { saveProfile } from "./profile";

const describeDb = process.env.DATABASE_URL ? describe : describe.skip;

describeDb("profile", () => {
  it("rejects an unknown city and keeps a valid profile", async () => {
    await expect(saveProfile({ displayName: "Илья", city: "atlantis" })).rejects.toThrow(/город/);
    const saved = await saveProfile({
      displayName: "Илья",
      bio: "Люблю старое кино.",
      city: "saint_petersburg",
      interests: ["cinema", "nope"],
    });
    expect(saved.city).toBe("saint_petersburg");
    expect(saved.interests).toEqual(["cinema"]);
    await closeDb();
  });
});
