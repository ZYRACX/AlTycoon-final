import { useQuery } from "@tanstack/react-query";
import { fetchAdminMe } from "../api";

export function useAdminMe() {
  return useQuery({
    queryKey: ["admin", "me"],
    queryFn: fetchAdminMe,
    retry: false,
  });
}
