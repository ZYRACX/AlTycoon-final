import { cn } from "@/lib/utils";

export type ChartPoint = { label: string; value: number };

function hasData(data: ChartPoint[]): boolean {
  return data.some((point) => point.value !== 0);
}

function bounds(data: ChartPoint[]): { min: number; max: number } {
  const values = data.map((point) => point.value);
  return { min: Math.min(0, ...values), max: Math.max(0, ...values) };
}

function pathPoints(data: ChartPoint[], width: number, height: number, pad: number): string {
  const { min, max } = bounds(data);
  const span = max - min || 1;
  const innerW = width - pad * 2;
  const innerH = height - pad * 2;
  const step = data.length > 1 ? innerW / (data.length - 1) : 0;
  return data
    .map((point, index) => {
      const x = pad + index * step;
      const y = pad + innerH - ((point.value - min) / span) * innerH;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
}

export function LineChart({
  data,
  title,
  accentClass = "text-emerald-400",
}: {
  data: ChartPoint[];
  title: string;
  accentClass?: string;
}) {
  const width = 600;
  const height = 200;
  const pad = 14;
  const { min, max } = bounds(data);
  const span = max - min || 1;
  const innerH = height - pad * 2;
  const baseY = pad + innerH - ((0 - min) / span) * innerH;
  const points = data.length > 0 ? pathPoints(data, width, height, pad) : "";
  const area =
    data.length > 0
      ? `${pad},${baseY.toFixed(1)} ${points} ${(width - pad).toFixed(1)},${baseY.toFixed(1)}`
      : "";

  return (
    <div className="flex flex-col gap-2">
      <div className={cn("relative h-44 w-full", accentClass)}>
        {hasData(data) ? (
          <svg
            viewBox={`0 0 ${width} ${height}`}
            preserveAspectRatio="none"
            className="h-full w-full"
            role="img"
            aria-label={title}
          >
            <title>{title}</title>
            <line x1={pad} y1={baseY} x2={width - pad} y2={baseY} stroke="currentColor" strokeOpacity="0.2" />
            <line x1={pad} y1={pad} x2={width - pad} y2={pad} stroke="currentColor" strokeOpacity="0.08" />
            <polygon points={area} fill="currentColor" fillOpacity="0.12" />
            <polyline
              points={points}
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        ) : (
          <div className="flex h-full items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">
            No activity in this period yet.
          </div>
        )}
        <span className="pointer-events-none absolute right-1 top-0 text-[10px] text-muted-foreground">
          {min < 0 ? `min ${min} · max ${max}` : `max ${max}`}
        </span>
      </div>
      {data.length > 0 ? (
        <div className="flex justify-between text-[10px] text-muted-foreground">
          <span>{data[0]?.label}</span>
          <span>{data[Math.floor(data.length / 2)]?.label}</span>
          <span>{data[data.length - 1]?.label}</span>
        </div>
      ) : null}
    </div>
  );
}

export function BarChart({
  data,
  title,
  accentClass = "bg-sky-400/70",
}: {
  data: ChartPoint[];
  title: string;
  accentClass?: string;
}) {
  const max = Math.max(1, ...data.map((point) => point.value));
  return (
    <div className="flex flex-col gap-2" role="img" aria-label={title}>
      <div className="flex h-40 items-end gap-1">
        {hasData(data) ? (
          data.map((point, index) => (
            <div
              key={`${point.label}-${index}`}
              className="group flex h-full flex-1 items-end"
              title={`${point.label}: ${point.value}`}
            >
              <div
                className={cn("w-full rounded-t-sm transition-colors", accentClass)}
                style={{
                  height: point.value > 0 ? `${Math.max(2, (point.value / max) * 100)}%` : "0%",
                }}
              />
            </div>
          ))
        ) : (
          <div className="flex h-full w-full items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">
            No activity in this period yet.
          </div>
        )}
      </div>
      {data.length > 0 ? (
        <div className="flex justify-between text-[10px] text-muted-foreground">
          <span>{data[0]?.label}</span>
          <span>{data[data.length - 1]?.label}</span>
        </div>
      ) : null}
    </div>
  );
}

export function HorizontalBars({
  data,
  title,
}: {
  data: { label: string; value: number; hint?: string }[];
  title: string;
}) {
  const max = Math.max(1, ...data.map((row) => row.value));
  if (data.length === 0) {
    return (
      <div className="rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
        No items in circulation yet.
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3" role="img" aria-label={title}>
      {data.map((row, index) => (
        <div key={`${row.label}-${index}`} className="flex flex-col gap-1">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="truncate font-medium">{row.label}</span>
            <span className="tabular-nums text-muted-foreground">
              {row.value.toLocaleString("en-US")}
              {row.hint ? ` · ${row.hint}` : ""}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-amber-400/70"
              style={{ width: `${Math.max(2, (row.value / max) * 100)}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
