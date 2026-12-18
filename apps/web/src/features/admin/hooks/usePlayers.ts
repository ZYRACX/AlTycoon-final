import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  BalanceAdjustmentInput,
  PlayerItemChangeInput,
  PlayerListQueryInput,
  PlayerUpdateInput,
  PlayerActivityQuery,
} from "@tycoon/shared";
import {
  adjustPlayerBalance,
  changePlayerItems,
  fetchPlayerDetail,
  fetchPlayerActivity,
  fetchPlayers,
  updatePlayer,
} from "../api";

function useInvalidateAdmin() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: ["admin"] });
}

export function usePlayers(query: PlayerListQueryInput) {
  return useQuery({
    queryKey: ["admin", "players", query],
    queryFn: () => fetchPlayers(query),
    placeholderData: keepPreviousData,
    retry: false,
  });
}

export function usePlayerDetail(playerId: string | null) {
  return useQuery({
    queryKey: ["admin", "player", playerId],
    queryFn: () => fetchPlayerDetail(playerId as string),
    enabled: playerId !== null,
    retry: false,
  });
}

export function usePlayerActivity(playerId: string, query: PlayerActivityQuery) {
  return useQuery({
    queryKey: ["admin", "player", playerId, "activity", query],
    queryFn: () => fetchPlayerActivity(playerId, query),
    placeholderData: keepPreviousData,
    retry: false,
  });
}

export function useUpdatePlayer(playerId: string) {
  const invalidate = useInvalidateAdmin();
  return useMutation({
    mutationFn: (input: PlayerUpdateInput) => updatePlayer(playerId, input),
    onSuccess: invalidate,
  });
}

export function useAdjustBalance(playerId: string) {
  const invalidate = useInvalidateAdmin();
  return useMutation({
    mutationFn: (input: BalanceAdjustmentInput) => adjustPlayerBalance(playerId, input),
    onSuccess: invalidate,
  });
}

export function useChangePlayerItems(playerId: string) {
  const invalidate = useInvalidateAdmin();
  return useMutation({
    mutationFn: (input: PlayerItemChangeInput) => changePlayerItems(playerId, input),
    onSuccess: invalidate,
  });
}
