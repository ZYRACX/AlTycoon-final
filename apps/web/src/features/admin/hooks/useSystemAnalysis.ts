import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { SystemAnalysisQueryInput } from "@tycoon/shared";
import { fetchSystemAnalysis } from "../api";

export function useSystemAnalysis(query: SystemAnalysisQueryInput) {
  return useQuery({
    queryKey: ["admin", "system-analysis", query],
    queryFn: () => fetchSystemAnalysis(query),
    placeholderData: keepPreviousData,
    retry: false,
  });
}
