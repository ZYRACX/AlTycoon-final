import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { SettingsUpdateInput } from "@tycoon/shared";
import { fetchSettings, updateSettings } from "../api";

export function useSettings() {
  return useQuery({
    queryKey: ["admin", "settings"],
    queryFn: fetchSettings,
    retry: false,
  });
}

export function useUpdateSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SettingsUpdateInput) => updateSettings(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin"] }),
  });
}
