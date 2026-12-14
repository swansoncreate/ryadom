import { z } from "zod";

export const healthResponseSchema = z.object({
  status: z.literal("ok"),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;

export function handleHealth(): Response {
  const body: HealthResponse = healthResponseSchema.parse({ status: "ok" });
  return Response.json(body);
}
