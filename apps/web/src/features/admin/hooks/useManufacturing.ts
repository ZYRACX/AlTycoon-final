import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ManufacturingConfigUpdateInput } from "@tycoon/shared";
import { fetchManufacturingConfig, updateManufacturingConfig } from "../api";

export function useManufacturingConfig() {
  return useQuery({
    queryKey: ["admin", "manufacturing", "config"],
    queryFn: fetchManufacturingConfig,
    retry: false,
  });
}

export function useUpdateManufacturingConfig() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: ManufacturingConfigUpdateInput) => updateManufacturingConfig(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin"] }),
  });
}
