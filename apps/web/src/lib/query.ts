import { QueryClient } from "@tanstack/react-query";
import { QUERY_RETRY, QUERY_STALE_MS } from "@tycoon/shared";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: QUERY_STALE_MS,
      retry: QUERY_RETRY,
      refetchOnWindowFocus: false,
    },
    mutations: {
      retry: 0,
    },
  },
});
