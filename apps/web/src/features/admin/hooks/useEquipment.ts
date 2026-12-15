import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { EquipmentCreateInput, EquipmentUpdateInput } from "@tycoon/shared";
import {
  createEquipment,
  disableEquipment,
  fetchEquipment,
  updateEquipment,
} from "../api";

function useInvalidateAdmin() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: ["admin"] });
}

export function useEquipment() {
  return useQuery({
    queryKey: ["admin", "equipment"],
    queryFn: fetchEquipment,
    retry: false,
  });
}

export function useCreateEquipment() {
  const invalidate = useInvalidateAdmin();
  return useMutation({
    mutationFn: (input: EquipmentCreateInput) => createEquipment(input),
    onSuccess: invalidate,
  });
}

export function useUpdateEquipment() {
  const invalidate = useInvalidateAdmin();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: EquipmentUpdateInput }) =>
      updateEquipment(id, input),
    onSuccess: invalidate,
  });
}

export function useDisableEquipment() {
  const invalidate = useInvalidateAdmin();
  return useMutation({
    mutationFn: (id: string) => disableEquipment(id),
    onSuccess: invalidate,
  });
}
