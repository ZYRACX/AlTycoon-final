import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  InventoryHistoryQueryInput,
  InventoryListQueryInput,
  PlayerItemChangeInput,
} from "@tycoon/shared";
import { changePlayerItems, fetchInventory, fetchInventoryHistory } from "../api";

export function useInventory(query: InventoryListQueryInput) {
  return useQuery({
    queryKey: ["admin", "inventory", query],
    queryFn: () => fetchInventory(query),
    placeholderData: keepPreviousData,
    retry: false,
  });
}

export function useInventoryHistory(query: InventoryHistoryQueryInput) {
  return useQuery({
    queryKey: ["admin", "inventory", "history", query],
    queryFn: () => fetchInventoryHistory(query),
    placeholderData: keepPreviousData,
    retry: false,
  });
}

export function useChangeItems() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ playerId, input }: { playerId: string; input: PlayerItemChangeInput }) =>
      changePlayerItems(playerId, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin"] }),
  });
}
