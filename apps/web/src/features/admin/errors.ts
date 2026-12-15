import { ApiError } from "@/lib/api";

export function adminErrorText(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error) return "Something went wrong. Try again.";
  return "";
}
