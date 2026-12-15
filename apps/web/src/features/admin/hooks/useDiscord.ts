import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DISCORD_STATUS_HEARTBEAT_MS } from "@tycoon/shared";
import {
  fetchDiscordCommands,
  fetchDiscordEmojis,
  fetchDiscordStatus,
  refreshDiscordEmojis,
} from "../api";

export function useDiscordStatus() {
  return useQuery({
    queryKey: ["admin", "discord", "status"],
    queryFn: fetchDiscordStatus,
    refetchInterval: DISCORD_STATUS_HEARTBEAT_MS,
    retry: false,
  });
}

export function useDiscordCommands() {
  return useQuery({
    queryKey: ["admin", "discord", "commands"],
    queryFn: fetchDiscordCommands,
    retry: false,
  });
}

export function useDiscordEmojis() {
  return useQuery({
    queryKey: ["admin", "discord", "emojis"],
    queryFn: fetchDiscordEmojis,
    refetchInterval: DISCORD_STATUS_HEARTBEAT_MS,
    retry: false,
  });
}

export function useRefreshDiscordEmojis() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: refreshDiscordEmojis,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin", "discord"] }),
  });
}
