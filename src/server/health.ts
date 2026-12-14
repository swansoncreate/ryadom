import { z } from "zod";
import { probeGateway, type GatewayState } from "./xai/gateway";

export const healthResponseSchema = z.object({
  status: z.literal("ok"),
  gateway: z.enum(["ok", "nokey", "unreachable", "unauthorized"]),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;

export async function handleHealth(fetchImpl?: typeof fetch): Promise<Response> {
  const gateway: GatewayState = await probeGateway(fetchImpl);
  const body: HealthResponse = healthResponseSchema.parse({ status: "ok", gateway });
  return Response.json(body);
}
