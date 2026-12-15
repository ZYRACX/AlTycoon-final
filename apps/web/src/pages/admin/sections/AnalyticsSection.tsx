import { BarChart, HorizontalBars, LineChart } from "@/components/admin/charts";
import {
  ErrorBlock,
  LoadingBlock,
  PageHeader,
  Panel,
} from "@/components/admin/primitives";
import { adminErrorText } from "@/features/admin/errors";
import { useAnalytics } from "@/features/admin/hooks/useDashboard";
import { formatDay, formatMoney, formatNumber } from "@/lib/format";

export function AnalyticsSection() {
  const analytics = useAnalytics();
  const data = analytics.data;

  const totalRegistrations = data?.registrations.reduce((sum, point) => sum + point.count, 0) ?? 0;
  const totalMining = data?.miningActivity.reduce((sum, point) => sum + point.count, 0) ?? 0;
  const totalVolume = data?.transactionVolume.reduce((sum, point) => sum + point.volume, 0) ?? 0;
  const peakActive = data?.activePlayers.reduce((max, point) => Math.max(max, point.count), 0) ?? 0;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Analytics"
        description="Backend-aggregated trends for the last 14 days. Empty days show zero."
        actions={
          analytics.isFetching ? (
            <span className="text-xs text-muted-foreground">Refreshing...</span>
          ) : (
            <button
              type="button"
              className="text-xs text-emerald-300 hover:underline"
              onClick={() => analytics.refetch()}
            >
              Refresh
            </button>
          )
        }
      />

      {analytics.isLoading ? <LoadingBlock rows={6} /> : null}
      {analytics.isError ? (
        <ErrorBlock message={adminErrorText(analytics.error)} onRetry={() => analytics.refetch()} />
      ) : null}

      {data ? (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Panel>
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Registrations</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{formatNumber(totalRegistrations)}</p>
            </Panel>
            <Panel>
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Peak active players</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{formatNumber(peakActive)}</p>
            </Panel>
            <Panel>
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Mining operations</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{formatNumber(totalMining)}</p>
            </Panel>
            <Panel>
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Transaction volume</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{formatMoney(totalVolume)}</p>
            </Panel>
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <Panel title="Player registration trends">
              <LineChart
                title="Player registrations per day"
                data={data.registrations.map((point) => ({
                  label: formatDay(point.date),
                  value: point.count,
                }))}
              />
            </Panel>
            <Panel title="Daily active players">
              <LineChart
                title="Daily active players"
                accentClass="text-sky-400"
                data={data.activePlayers.map((point) => ({
                  label: formatDay(point.date),
                  value: point.count,
                }))}
              />
            </Panel>
            <Panel title="Mining activity">
              <BarChart
                title="Mining operations per day"
                accentClass="bg-amber-400/70"
                data={data.miningActivity.map((point) => ({
                  label: formatDay(point.date),
                  value: point.count,
                }))}
              />
            </Panel>
            <Panel title="Economy transaction volume">
              <BarChart
                title="Transaction volume per day"
                accentClass="bg-violet-400/70"
                data={data.transactionVolume.map((point) => ({
                  label: formatDay(point.date),
                  value: point.volume,
                }))}
              />
            </Panel>
            <Panel title="Money circulation over time">
              <LineChart
                title="Net money flow per day"
                data={data.moneyCirculation.map((point) => ({
                  label: formatDay(point.date),
                  value: point.netFlow,
                }))}
              />
            </Panel>
            <Panel title="Item collection distribution">
              <HorizontalBars
                title="Item collection distribution"
                data={data.itemDistribution.map((row) => ({
                  label: row.name,
                  value: row.quantity,
                  hint: row.rarity.toLowerCase().replace("_", " "),
                }))}
              />
            </Panel>
          </div>
        </>
      ) : null}
    </div>
  );
}
