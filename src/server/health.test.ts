import { describe, expect, it } from "vitest";
import { handleHealth } from "./health";

describe("GET /api/health", () => {
  it("returns JSON { status: ok }", async () => {
    const response = handleHealth();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
    await expect(response.json()).resolves.toEqual({ status: "ok" });
  });
});
