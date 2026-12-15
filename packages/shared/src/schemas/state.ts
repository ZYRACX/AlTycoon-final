import { z } from "zod";
import { EVENTS_PAGE_SIZE, EVENTS_PAGE_SIZE_MAX } from "../constants";

export const EventsQuerySchema = z
  .object({
    since: z.coerce.number().int().min(0).default(0),
    limit: z.coerce.number().int().min(1).max(EVENTS_PAGE_SIZE_MAX).default(EVENTS_PAGE_SIZE),
  })
  .strict();

export const StateSyncSchema = z
  .object({
    sinceSeq: z.number().int().min(0),
  })
  .strict();

export type EventsQueryInput = z.infer<typeof EventsQuerySchema>;
export type StateSyncInput = z.infer<typeof StateSyncSchema>;
