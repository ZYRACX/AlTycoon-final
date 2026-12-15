import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { MiningConfigUpdateInput } from "@tycoon/shared";
import { fetchMiningConfig, fetchMiningStatistics, updateMiningConfig } from "../api";

export function useMiningConfig() {
  return useQuery({
    queryKey: ["admin", "mining", "config"],
    queryFn: fetchMiningConfig,
    retry: false,
  });
}

export function useMiningStatistics() {
  return useQuery({
    queryKey: ["admin", "mining", "statistics"],
    queryFn: fetchMiningStatistics,
    retry: false,
  });
}

export function useUpdateMiningConfig() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: MiningConfigUpdateInput) => updateMiningConfig(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin"] }),
  });
}
