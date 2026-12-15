import { useQuery } from "@tanstack/react-query";
import { fetchAnalytics, fetchDashboardOverview } from "../api";

export function useDashboardOverview() {
  return useQuery({
    queryKey: ["admin", "dashboard", "overview"],
    queryFn: fetchDashboardOverview,
    retry: false,
  });
}

export function useAnalytics() {
  return useQuery({
    queryKey: ["admin", "dashboard", "analytics"],
    queryFn: fetchAnalytics,
    retry: false,
  });
}
