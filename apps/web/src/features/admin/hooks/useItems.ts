import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ItemCreateInput, ItemListQueryInput, ItemUpdateInput } from "@tycoon/shared";
import { createItem, disableItem, fetchItems, updateItem } from "../api";

function useInvalidateAdmin() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: ["admin"] });
}

export function useItems(query: ItemListQueryInput) {
  return useQuery({
    queryKey: ["admin", "items", query],
    queryFn: () => fetchItems(query),
    placeholderData: keepPreviousData,
    retry: false,
  });
}

export function useCreateItem() {
  const invalidate = useInvalidateAdmin();
  return useMutation({
    mutationFn: (input: ItemCreateInput) => createItem(input),
    onSuccess: invalidate,
  });
}

export function useUpdateItem() {
  const invalidate = useInvalidateAdmin();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: ItemUpdateInput }) => updateItem(id, input),
    onSuccess: invalidate,
  });
}

export function useDisableItem() {
  const invalidate = useInvalidateAdmin();
  return useMutation({
    mutationFn: (id: string) => disableItem(id),
    onSuccess: invalidate,
  });
}
