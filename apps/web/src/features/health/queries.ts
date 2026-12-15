import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";

export type HealthResponse = { status: "ok"; db: "up" };

// GET /api/v1/health. One query key per resource (docs/client-server.md §6).
export function useApiHealth() {
  return useQuery({
    queryKey: ["health"],
    queryFn: () => apiFetch<HealthResponse>("/health"),
    retry: false,
  });
}
