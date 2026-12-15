import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { AuditLogQueryInput } from "@tycoon/shared";
import { fetchAuditLogs } from "../api";

export function useAuditLogs(query: AuditLogQueryInput) {
  return useQuery({
    queryKey: ["admin", "audit", query],
    queryFn: () => fetchAuditLogs(query),
    placeholderData: keepPreviousData,
    retry: false,
  });
}
