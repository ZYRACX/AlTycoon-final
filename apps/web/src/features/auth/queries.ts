import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AuthResult, UserView } from "@tycoon/shared";
import { fetchMe, login, logout, register } from "./api";

// One query key per resource (docs/client-server.md §6).
// `user: null` means "signed out". It is a value, so the query does not run again.
export type MeResponse = { user: UserView | null };

export function useMe(enabled: boolean) {
  return useQuery<MeResponse>({
    queryKey: ["me"],
    queryFn: fetchMe,
    enabled,
    retry: false,
  });
}

export function useLogin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: login,
    onSuccess: (result: AuthResult) => queryClient.setQueryData(["me"], { user: result.user }),
  });
}

export function useRegister() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: register,
    onSuccess: (result: AuthResult) => queryClient.setQueryData(["me"], { user: result.user }),
  });
}

export function useLogout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: logout,
    onSettled: () => queryClient.setQueryData<MeResponse>(["me"], { user: null }),
  });
}
