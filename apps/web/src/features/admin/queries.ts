import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ADMIN_SEARCH_LIMIT, ADMIN_SEARCH_MIN, type AdminUserDetail } from "@tycoon/shared";
import { banUser, fetchUserDetail, searchUsers, unbanUser } from "./api";

export function useAdminSearch(query: string) {
  const value = query.trim();
  return useQuery({
    queryKey: ["admin", "users", value],
    queryFn: () => searchUsers({ query: value, limit: ADMIN_SEARCH_LIMIT }),
    enabled: value.length >= ADMIN_SEARCH_MIN,
    retry: false,
  });
}

export function useUserDetail(userId: string | null) {
  return useQuery({
    queryKey: ["admin", "user", userId],
    queryFn: () => fetchUserDetail(userId as string),
    enabled: userId !== null,
    retry: false,
  });
}

// After a ban or an unban, the detail card is replaced by the answer of the api,
// and the search list is read again.
function useDetailMutation<TVariables>(
  userId: string | null,
  mutationFn: (variables: TVariables) => Promise<AdminUserDetail>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: (detail) => {
      if (userId) queryClient.setQueryData(["admin", "user", userId], detail);
      void queryClient.invalidateQueries({ queryKey: ["admin", "users"] });
    },
  });
}

export function useBanUser(userId: string | null) {
  return useDetailMutation<string | undefined>(userId, (reason) =>
    banUser(userId as string, reason),
  );
}

export function useUnbanUser(userId: string | null) {
  return useDetailMutation<void>(userId, () => unbanUser(userId as string));
}
