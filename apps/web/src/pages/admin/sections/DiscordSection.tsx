import { Bot, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Badge,
  EmptyBlock,
  ErrorBlock,
  LoadingBlock,
  PageHeader,
  Panel,
  StatCard,
  Table,
} from "@/components/admin/primitives";
import { adminErrorText } from "@/features/admin/errors";
import { useCanWrite } from "@/features/admin/hooks/useCanWrite";
import {
  useDiscordCommands,
  useDiscordEmojis,
  useDiscordStatus,
  useRefreshDiscordEmojis,
} from "@/features/admin/hooks/useDiscord";
import { formatDate } from "@/lib/format";

export function DiscordSection() {
  const canWrite = useCanWrite();
  const status = useDiscordStatus();
  const commands = useDiscordCommands();
  const emojis = useDiscordEmojis();
  const refresh = useRefreshDiscordEmojis();

  const data = status.data;
  const emojiRows = emojis.data?.emojis ?? [];

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Discord"
        description="Bot connection, slash commands and application-owned emoji mappings reported by the separate bot app. The bot token is never shown."
        actions={
          canWrite ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={refresh.isPending}
              onClick={() => {
                void refresh
                  .mutateAsync()
                  .then(() => toast.success("Refresh requested. The bot updates on its next heartbeat."))
                  .catch((error: unknown) => toast.error(adminErrorText(error)));
              }}
            >
              <RefreshCw className={refresh.isPending ? "animate-spin" : ""} /> Refresh emojis
            </Button>
          ) : null
        }
      />

      {status.isLoading ? <LoadingBlock rows={4} /> : null}
      {status.isError ? (
        <ErrorBlock message={adminErrorText(status.error)} onRetry={() => status.refetch()} />
      ) : null}

      {data ? (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Bot connection"
              value={data.connected ? "Connected" : data.tokenConfigured ? "Disconnected" : "Not configured"}
              tone={data.connected ? "good" : data.tokenConfigured ? "warn" : "default"}
              hint={data.tokenConfigured ? "Bot is reporting status" : "Set DISCORD_BOT_TOKEN in apps/discord-bot/.env and start the bot"}
              icon={<Bot className="size-4" />}
            />
            <StatCard
              label="Bot username"
              value={data.botUsername ?? "—"}
              hint={data.applicationId ? `App ID ${data.applicationId}` : "Application ID not known"}
            />
            <StatCard
              label="Slash commands"
              value={String(data.commandsRegistered)}
              hint="Global commands registered"
            />
            <StatCard
              label="Application emojis"
              value={String(data.emojiCount)}
              hint={
                data.missingEmojis.length > 0
                  ? `${data.missingEmojis.length} mapped emoji missing`
                  : "All mapped emojis found"
              }
              tone={data.missingEmojis.length > 0 ? "warn" : "good"}
            />
          </div>

          <Panel title="Connection details">
            <div className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Token configured</p>
                <p>{data.tokenConfigured ? "Yes" : "No"}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Application ID</p>
                <p className="font-mono">{data.applicationId ?? "—"}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Last connected</p>
                <p>{formatDate(data.lastConnectedAt)}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Last emoji refresh</p>
                <p>{formatDate(data.lastEmojiRefreshAt)}</p>
              </div>
              <div className="sm:col-span-2">
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Missing emojis</p>
                <div className="mt-1 flex flex-wrap gap-1">
                  {data.missingEmojis.length === 0 ? (
                    <span>None</span>
                  ) : (
                    data.missingEmojis.map((name) => (
                      <Badge key={name} tone="warn">
                        {name}
                      </Badge>
                    ))
                  )}
                </div>
              </div>
            </div>
          </Panel>

          <Panel title="Recent Discord errors" description="Last 20 errors reported by the bot">
            {data.recentErrors.length === 0 ? (
              <EmptyBlock>No Discord error has been recorded.</EmptyBlock>
            ) : (
              <Table headers={["When", "Context", "Message"]}>
                {data.recentErrors.map((row, index) => (
                  <tr key={`${row.at}-${index}`}>
                    <td className="whitespace-nowrap px-3 py-2 text-muted-foreground">
                      {formatDate(row.at)}
                    </td>
                    <td className="px-3 py-2 font-mono text-xs">{row.context}</td>
                    <td className="px-3 py-2 text-xs text-muted-foreground">{row.message}</td>
                  </tr>
                ))}
              </Table>
            )}
          </Panel>
        </>
      ) : null}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Panel title="Registered slash commands">
          {commands.isLoading ? <LoadingBlock rows={5} /> : null}
          {commands.isError ? (
            <ErrorBlock message={adminErrorText(commands.error)} onRetry={() => commands.refetch()} />
          ) : null}
          {commands.data ? (
            <Table headers={["Command", "Description"]}>
              {commands.data.commands.map((command) => (
                <tr key={command.name}>
                  <td className="px-3 py-2 font-mono text-xs text-emerald-300">/{command.name}</td>
                  <td className="px-3 py-2 text-muted-foreground">{command.description}</td>
                </tr>
              ))}
            </Table>
          ) : null}
        </Panel>

        <Panel title="Application emoji mappings">
          {emojis.isLoading ? <LoadingBlock rows={5} /> : null}
          {emojis.isError ? (
            <ErrorBlock message={adminErrorText(emojis.error)} onRetry={() => emojis.refetch()} />
          ) : null}
          {emojis.data && !emojis.data.configured ? (
            <EmptyBlock>
              The bot has not reported yet. Set DISCORD_BOT_TOKEN and DISCORD_APPLICATION_ID in
              apps/discord-bot/.env, then start the bot with pnpm bot.
            </EmptyBlock>
          ) : null}
          {emojiRows.length > 0 ? (
            <Table headers={["Emoji name", "Emoji ID", "Animated", "Available", "Mapped item"]}>
              {emojiRows.map((row, index) => (
                <tr key={`${row.emojiName}-${row.mappedItem ?? "extra"}-${index}`}>
                  <td className="px-3 py-2 font-mono text-xs">
                    {row.fallback} {row.emojiName}
                  </td>
                  <td className="px-3 py-2 font-mono text-xs text-muted-foreground">
                    {row.emojiId ?? "—"}
                  </td>
                  <td className="px-3 py-2">{row.animated ? "Yes" : "No"}</td>
                  <td className="px-3 py-2">
                    {row.available ? <Badge tone="good">Available</Badge> : <Badge tone="warn">Fallback</Badge>}
                  </td>
                  <td className="px-3 py-2 font-mono text-xs">{row.mappedItem ?? "—"}</td>
                </tr>
              ))}
            </Table>
          ) : null}
        </Panel>
      </div>
    </div>
  );
}
