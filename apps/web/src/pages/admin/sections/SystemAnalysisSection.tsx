import { Compass, Pickaxe } from "lucide-react";
import { useState } from "react";
import type { SystemAnalysisQueryInput } from "@tycoon/shared";
import { HorizontalBars } from "@/components/admin/charts";
import {
  Badge,
  EmptyBlock,
  ErrorBlock,
  LoadingBlock,
  PageHeader,
  Pagination,
  Panel,
  StatCard,
  Table,
} from "@/components/admin/primitives";
import { adminErrorText } from "@/features/admin/errors";
import { useSystemAnalysis } from "@/features/admin/hooks/useSystemAnalysis";
import { formatDate, formatNumber } from "@/lib/format";

export function SystemAnalysisSection({ action }: { action: SystemAnalysisQueryInput["action"] }) {
  const [page, setPage] = useState(1);
  const analysis = useSystemAnalysis({ action, page, pageSize: 25 });
  const data = analysis.data;
  const isMining = action === "MINING";

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={`System Analysis · ${isMining ? "Mining" : "Exploration"}`}
        description={`Tracked ${isMining ? "mining" : "exploration"} activity of all players.`}
      />

      {analysis.isLoading ? <LoadingBlock rows={4} /> : null}
      {analysis.isError ? (
        <ErrorBlock message={adminErrorText(analysis.error)} onRetry={() => analysis.refetch()} />
      ) : null}

      {data ? (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard
              label="Total actions"
              value={formatNumber(data.summary.totalActions)}
              icon={isMining ? <Pickaxe className="size-4" /> : <Compass className="size-4" />}
            />
            <StatCard label="Players active" value={formatNumber(data.summary.players)} />
            <StatCard label="Items collected" value={formatNumber(data.summary.itemsCollected)} tone="good" />
            <StatCard label="XP earned" value={formatNumber(data.summary.xpEarned)} />
          </div>

          <Panel title="Items found" description="Total quantity per item across all actions.">
            {data.summary.byItem.length === 0 ? (
              <EmptyBlock>No activity tracked yet.</EmptyBlock>
            ) : (
              <HorizontalBars
                title={isMining ? "Items mined" : "Items found"}
                data={data.summary.byItem.map((row) => ({
                  label: row.itemName,
                  value: row.quantity,
                  hint: `${row.actions} actions`,
                }))}
              />
            )}
          </Panel>

          <Panel title="Activity" description={`${formatNumber(data.total)} actions tracked`}>
            {data.items.length === 0 ? (
              <EmptyBlock>No activity tracked yet.</EmptyBlock>
            ) : (
              <>
                <Table headers={["When", "Player", "Items", "XP"]}>
                  {data.items.map((entry) => (
                    <tr key={entry.id}>
                      <td className="whitespace-nowrap px-3 py-2 text-muted-foreground">
                        {formatDate(entry.createdAt)}
                      </td>
                      <td className="px-3 py-2 font-medium">{entry.playerName}</td>
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap gap-1">
                          {entry.items.map((item) => (
                            <Badge key={item.itemId}>
                              {item.itemName} ×{formatNumber(item.quantity)}
                            </Badge>
                          ))}
                        </div>
                      </td>
                      <td className="px-3 py-2 tabular-nums">+{formatNumber(entry.xp)}</td>
                    </tr>
                  ))}
                </Table>
                <div className="mt-3">
                  <Pagination
                    page={data.page}
                    totalPages={data.totalPages}
                    total={data.total}
                    onPage={setPage}
                  />
                </div>
              </>
            )}
          </Panel>
        </>
      ) : null}
    </div>
  );
}
