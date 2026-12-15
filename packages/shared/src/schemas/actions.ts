import { z } from "zod";

export const ActionCommandSchema = z
  .object({
    actionId: z.string().uuid(),
    type: z.string().trim().min(1),
    payload: z.record(z.unknown()),
    expectedRevision: z.number().int().min(0),
  })
  .strict();

export type ActionCommandInput = z.infer<typeof ActionCommandSchema>;
