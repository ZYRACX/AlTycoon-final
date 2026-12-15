import { z } from "zod";
import {
  ADMIN_SEARCH_LIMIT,
  ADMIN_SEARCH_MAX,
  ADMIN_SEARCH_MIN,
  BAN_REASON_MAX,
} from "../constants";

// Contract: docs/api.md §12. Only an admin can call these routes.
export const UserIdSchema = z.string().uuid();

export const AdminSearchSchema = z.object({
  query: z.string().trim().min(ADMIN_SEARCH_MIN).max(ADMIN_SEARCH_MAX),
  limit: z.coerce.number().int().min(1).max(ADMIN_SEARCH_LIMIT).default(ADMIN_SEARCH_LIMIT),
});

export const BanUserSchema = z.object({
  reason: z.string().trim().max(BAN_REASON_MAX).optional(),
});

export type AdminSearchInput = z.infer<typeof AdminSearchSchema>;
export type BanUserInput = z.infer<typeof BanUserSchema>;
