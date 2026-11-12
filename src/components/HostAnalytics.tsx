import { Maximize2, Minimize2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { useTheme } from "@/components/ThemeProvider";
import {
  METRICS,
  formatMetric,
  latestMetric,
  metricYDomain,
  topMetricPlayerIds,
  type MetricKey,
  type MetricPlayer,
} from "@/lib/analytics";
import { resolveDark } from "@/lib/theme";

export type AnalyticsPlayer = MetricPlayer & { name: string };

const LIGHT_PALETTE = [
  "#16a34a", "#2563eb", "#dc2626", "#ea580c", "#9333ea", "#0891b2",
  "#db2777", "#65a30d", "#0f766e", "#b45309", "#4f46e5", "#be123c",
];
const DARK_PALETTE = [
  "#4ade80", "#60a5fa", "#f87171", "#fb923c", "#c084fc", "#22d3ee",
  "#f472b6", "#a3e635", "#2dd4bf", "#fbbf24", "#818cf8", "#fb7185",
];

export function HostAnalytics({
  players,
  gameLength,
}: {
  players: AnalyticsPlayer[];
  gameLength: number;
}) {
  const { theme } = useTheme();
  const [systemDark, setSystemDark] = useState(false);
  const [focus, setFocus] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<MetricKey | null>(null);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const update = () => setSystemDark(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!expanded) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setExpanded(null);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [expanded]);

  if (!players.length) return null;
  const palette = resolveDark(theme, systemDark) ? DARK_PALETTE : LIGHT_PALETTE;
  const colorFor = (player: AnalyticsPlayer) =>
    palette[players.findIndex((item) => item.id === player.id) % palette.length]!;
  const toggleFocus = (id: string) => setFocus((current) => (current === id ? null : id));
  const expandedMetric = METRICS.find((metric) => metric.key === expanded);

  return (
    <>
      <div className="mt-6 grid gap-4 xl:grid-cols-2">
        {METRICS.map((metric) => (
          <MetricChart
            key={metric.key}
            metric={metric}
            players={players}
            gameLength={gameLength}
            focus={focus}
            colorFor={colorFor}
            onFocus={toggleFocus}
            onExpand={() => setExpanded(metric.key)}
          />
        ))}
      </div>
      <PlayerSelector players={players} focus={focus} onFocus={toggleFocus} />
      {expandedMetric ? (
        <div className="fixed inset-0 z-50 overflow-auto bg-background p-4 sm:p-8" role="dialog" aria-modal="true">
          <div className="mx-auto max-w-[1600px]">
            <MetricChart
              metric={expandedMetric}
              players={players}
              gameLength={gameLength}
              focus={focus}
              colorFor={colorFor}
              onFocus={toggleFocus}
              onExpand={() => setExpanded(null)}
              expanded
            />
            <PlayerSelector players={players} focus={focus} onFocus={toggleFocus} />
          </div>
        </div>
      ) : null}
    </>
  );
}

function MetricChart({
  metric,
  players,
  gameLength,
  focus,
  colorFor,
  onFocus,
  onExpand,
  expanded = false,
}: {
  metric: (typeof METRICS)[number];
  players: AnalyticsPlayer[];
  gameLength: number;
  focus: string | null;
  colorFor: (player: AnalyticsPlayer) => string;
  onFocus: (id: string) => void;
  onExpand: () => void;
  expanded?: boolean;
}) {
  const data = useMemo(
    () => buildSeries(players, metric.key, gameLength),
    [players, metric.key, gameLength],
  );
  const leaders = useMemo(() => new Set(topMetricPlayerIds(players, metric.key)), [players, metric.key]);
  const domain = useMemo(() => {
    const values = data.flatMap((row) =>
      players.map((player) => row[player.id]).filter((value): value is number => Number.isFinite(value)),
    );
    return metricYDomain(values);
  }, [data, players]);

  return (
    <section className="min-w-0 rounded-xl border border-input bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-foreground">{metric.label}</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {metric.shortLabel} · цветные линии — текущий топ-3
          </p>
        </div>
        <button
          type="button"
          onClick={onExpand}
          className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
          aria-label={expanded ? `Свернуть график «${metric.label}»` : `Развернуть график «${metric.label}»`}
        >
          {expanded ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
        </button>
      </div>
      <div className={expanded ? "mt-4 h-[calc(100vh-260px)] min-h-[360px]" : "mt-3 h-[280px]"}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis
              dataKey="cycle"
              type="number"
              domain={[0, gameLength]}
              allowDecimals={false}
              tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
            />
            <YAxis
              domain={domain}
              allowDataOverflow
              tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
              tickFormatter={formatMetric}
              width={44}
            />
            <Tooltip
              offset={18}
              allowEscapeViewBox={{ x: true, y: true }}
              wrapperStyle={{ zIndex: 40, pointerEvents: "none", maxWidth: "calc(100vw - 32px)" }}
              content={({ active, payload, label }) => {
                if (!active || !payload?.length) return null;
                const rows = payload
                  .filter((entry) => Number.isFinite(Number(entry.value)))
                  .sort((a, b) => Number(b.value) - Number(a.value));
                return (
                  <div className="max-h-64 overflow-y-auto rounded-lg border border-input bg-popover p-3 text-popover-foreground shadow-xl">
                    <p className="mb-2 text-xs font-semibold">Цикл {label} · {metric.label}</p>
                    <div className="grid grid-cols-3 gap-x-4 gap-y-1 text-xs">
                      {rows.map((entry) => (
                        <div key={String(entry.dataKey)} className="flex min-w-0 items-center justify-between gap-2">
                          <span className="truncate">{entry.name}</span>
                          <span className="shrink-0 font-semibold tabular-nums">{formatMetric(Number(entry.value))}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              }}
            />
            {players.map((player) => {
              const isLeader = leaders.has(player.id);
              const isFocused = focus === player.id;
              const dimmed = focus !== null && !isFocused;
              return (
                <Line
                  key={player.id}
                  dataKey={player.id}
                  name={player.name}
                  stroke={isLeader ? colorFor(player) : "var(--muted-foreground)"}
                  strokeOpacity={dimmed ? 0.12 : isLeader || isFocused ? 1 : 0.35}
                  strokeWidth={isFocused ? 4 : isLeader ? 2.5 : 1.25}
                  dot={false}
                  activeDot={{ r: isFocused ? 5 : 3 }}
                  isAnimationActive={false}
                  connectNulls
                  onClick={() => onFocus(player.id)}
                  style={{ cursor: "pointer" }}
                />
              );
            })}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
        {[...players]
          .filter((player) => leaders.has(player.id))
          .sort((a, b) => {
            const aValue = latestMetric(a)?.[metric.key] ?? (metric.key === "profit" ? a.total : 0);
            const bValue = latestMetric(b)?.[metric.key] ?? (metric.key === "profit" ? b.total : 0);
            return bValue - aValue;
          })
          .map((player) => (
            <button
              key={player.id}
              type="button"
              onClick={() => onFocus(player.id)}
              className="flex items-center gap-1.5 text-xs font-medium text-foreground"
            >
              <span className="size-2 rounded-full" style={{ backgroundColor: colorFor(player) }} />
              {player.name}
            </button>
          ))}
      </div>
    </section>
  );
}

function PlayerSelector({
  players,
  focus,
  onFocus,
}: {
  players: AnalyticsPlayer[];
  focus: string | null;
  onFocus: (id: string) => void;
}) {
  return (
    <section className="mt-4 rounded-xl border border-input bg-card p-3">
      <p className="mb-2 text-xs text-muted-foreground">
        Нажмите на игрока, чтобы подсветить его на всех четырёх графиках.
      </p>
      <div className="flex flex-wrap gap-1.5">
        {players.map((player) => (
          <button
            key={player.id}
            type="button"
            onClick={() => onFocus(player.id)}
            className={`rounded-full border px-2.5 py-1 text-xs ${
              focus === player.id
                ? "border-foreground bg-accent font-semibold text-foreground"
                : "border-input text-muted-foreground hover:text-foreground"
            }`}
          >
            {player.name}
          </button>
        ))}
      </div>
    </section>
  );
}

function buildSeries(players: AnalyticsPlayer[], key: MetricKey, gameLength: number) {
  const rows: Array<Record<string, number | undefined>> = [];
  for (let cycle = 0; cycle <= gameLength; cycle += 1) {
    const row: Record<string, number | undefined> = { cycle };
    for (const player of players) {
      if (cycle === 0) {
        row[player.id] = key === "researched" ? 1 : 0;
        continue;
      }
      const lastCycle = Math.max(
        player.cycleScores.length,
        ...player.metrics.map((metric) => metric.cycle),
        0,
      );
      if (cycle > lastCycle) continue;
      const snapshot = player.metrics.find((metric) => metric.cycle === cycle);
      if (snapshot) row[player.id] = snapshot[key];
      else if (key === "profit" && cycle <= player.cycleScores.length) {
        row[player.id] = player.cycleScores.slice(0, cycle).reduce((sum, score) => sum + score, 0);
      }
    }
    rows.push(row);
  }
  return rows;
}
