import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { EconomyConfigUpdateInput, TransactionListQueryInput } from "@tycoon/shared";
import {
  fetchEconomyConfig,
  fetchEconomyOverview,
  fetchEconomyStatistics,
  fetchEconomyTransactions,
  updateEconomyConfig,
} from "../api";

export function useEconomyOverview() {
  return useQuery({
    queryKey: ["admin", "economy", "overview"],
    queryFn: fetchEconomyOverview,
    retry: false,
  });
}

export function useEconomyTransactions(query: TransactionListQueryInput) {
  return useQuery({
    queryKey: ["admin", "economy", "transactions", query],
    queryFn: () => fetchEconomyTransactions(query),
    placeholderData: keepPreviousData,
    retry: false,
  });
}

export function useEconomyStatistics() {
  return useQuery({
    queryKey: ["admin", "economy", "statistics"],
    queryFn: fetchEconomyStatistics,
    retry: false,
  });
}

export function useEconomyConfig() {
  return useQuery({
    queryKey: ["admin", "economy", "config"],
    queryFn: fetchEconomyConfig,
    retry: false,
  });
}

export function useUpdateEconomyConfig() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: EconomyConfigUpdateInput) => updateEconomyConfig(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin"] }),
  });
}
