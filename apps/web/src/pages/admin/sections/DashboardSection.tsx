import {
  Activity,
  Boxes,
  CircleDollarSign,
  Pickaxe,
  ReceiptText,
  Users,
} from "lucide-react";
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
import { useDashboardOverview } from "@/features/admin/hooks/useDashboard";
import { formatDate, formatMoney, formatNumber } from "@/lib/format";

export function DashboardSection() {
  const overview = useDashboardOverview();

  const data = overview.data;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Dashboard"
        description="Live game overview from the backend database."
        actions={
          overview.isFetching ? (
            <span className="text-xs text-muted-foreground">Refreshing...</span>
          ) : null
        }
      />

      {overview.isLoading ? <LoadingBlock rows={4} /> : null}
      {overview.isError ? (
        <ErrorBlock message={adminErrorText(overview.error)} onRetry={() => overview.refetch()} />
      ) : null}

      {data ? (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <StatCard
              label="Total players"
              value={formatNumber(data.totalPlayers)}
              icon={<Users className="size-4" />}
            />
            <StatCard
              label="Active players"
              value={formatNumber(data.activePlayers)}
              hint="Active in the last 7 days"
              tone="good"
              icon={<Activity className="size-4" />}
            />
            <StatCard
              label="Money in circulation"
              value={formatMoney(data.totalMoneyInCirculation)}
              icon={<CircleDollarSign className="size-4" />}
            />
            <StatCard
              label="Items in circulation"
              value={formatNumber(data.totalItemsInCirculation)}
              icon={<Boxes className="size-4" />}
            />
            <StatCard
              label="Mining operations"
              value={formatNumber(data.totalMiningOperations)}
              icon={<Pickaxe className="size-4" />}
            />
            <StatCard
              label="Transactions"
              value={formatNumber(data.totalTransactions)}
              icon={<ReceiptText className="size-4" />}
            />
          </div>

          <Panel
            title="System health"
            description="Database and Discord connection state."
          >
            <div className="flex flex-wrap gap-6 text-sm">
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground">Database</span>
                <Badge tone={data.systemHealth.database === "up" ? "good" : "bad"}>
                  {data.systemHealth.database === "up" ? "Up" : "Down"}
                </Badge>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground">Discord bot</span>
                <Badge tone={data.systemHealth.discordConnected ? "good" : "default"}>
                  {data.systemHealth.discordConnected ? "Connected" : "Not connected"}
                </Badge>
              </div>
            </div>
          </Panel>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <Panel title="Recent player registrations">
              {data.recentRegistrations.length === 0 ? (
                <EmptyBlock>No players have registered yet.</EmptyBlock>
              ) : (
                <Table headers={["Player", "Discord ID", "Level", "Balance", "Joined"]}>
                  {data.recentRegistrations.map((player) => (
                    <tr key={player.id}>
                      <td className="px-3 py-2 font-medium">
                        {player.username ?? (player.displayName || "Miner")}
                      </td>
                      <td className="px-3 py-2 font-mono text-xs text-muted-foreground">
                        {player.discordId}
                      </td>
                      <td className="px-3 py-2">{player.level}</td>
                      <td className="px-3 py-2 tabular-nums">{formatMoney(player.money)}</td>
                      <td className="whitespace-nowrap px-3 py-2 text-muted-foreground">
                        {formatDate(player.createdAt)}
                      </td>
                    </tr>
                  ))}
                </Table>
              )}
            </Panel>

            <Panel title="Recent economic transactions">
              {data.recentTransactions.length === 0 ? (
                <EmptyBlock>No transactions yet.</EmptyBlock>
              ) : (
                <Table headers={["Player", "Type", "Amount", "When"]}>
                  {data.recentTransactions.map((tx) => (
                    <tr key={tx.id}>
                      <td className="px-3 py-2 font-medium">
                        {tx.playerUsername ?? tx.playerDiscordId ?? "—"}
                      </td>
                      <td className="px-3 py-2">
                        <Badge tone={tx.amount >= 0 ? "good" : "warn"}>{tx.type}</Badge>
                      </td>
                      <td
                        className={
                          tx.amount >= 0
                            ? "px-3 py-2 tabular-nums text-emerald-300"
                            : "px-3 py-2 tabular-nums text-rose-300"
                        }
                      >
                        {tx.amount >= 0 ? "+" : ""}
                        {formatMoney(tx.amount)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-muted-foreground">
                        {formatDate(tx.createdAt)}
                      </td>
                    </tr>
                  ))}
                </Table>
              )}
            </Panel>
          </div>
        </>
      ) : null}
    </div>
  );
}
