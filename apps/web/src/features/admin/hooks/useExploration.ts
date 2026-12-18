import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ExplorationConfigUpdateInput } from "@tycoon/shared";
import { fetchExplorationConfig, updateExplorationConfig } from "../api";

export function useExplorationConfig() {
  return useQuery({
    queryKey: ["admin", "exploration", "config"],
    queryFn: fetchExplorationConfig,
    retry: false,
  });
}

export function useUpdateExplorationConfig() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: ExplorationConfigUpdateInput) => updateExplorationConfig(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin"] }),
  });
}
