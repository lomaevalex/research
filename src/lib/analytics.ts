export type MetricKey = "profit" | "researched" | "demand" | "researchCost";

export type CycleMetric = {
  cycle: number;
  profit: number;
  researched: number;
  demand: number;
  researchCost: number;
};

export const METRICS: ReadonlyArray<{
  key: MetricKey;
  label: string;
  shortLabel: string;
}> = [
  { key: "profit", label: "Прибыль", shortLabel: "очки" },
  { key: "researched", label: "Исследованные сегменты", shortLabel: "клеток" },
  { key: "demand", label: "Средний спрос на активную фичу", shortLabel: "очков" },
  { key: "researchCost", label: "Затраты на ресерч", shortLabel: "исследовательских ходов" },
];

export type MetricPlayer = {
  id: string;
  cycleScores: number[];
  total: number;
  metrics: CycleMetric[];
};

export function latestMetric(player: MetricPlayer): CycleMetric | null {
  let latest: CycleMetric | null = null;
  for (const metric of player.metrics) {
    if (!latest || metric.cycle > latest.cycle) latest = metric;
  }
  return latest;
}

export function metricValue(player: MetricPlayer, key: MetricKey): number {
  const latest = latestMetric(player);
  if (latest) return latest[key];
  if (key === "profit") return player.total;
  return key === "researched" ? 1 : 0;
}

/** Ровно три лидера по выбранной метрике; ID делает равенство детерминированным. */
export function topMetricPlayerIds(players: MetricPlayer[], key: MetricKey): string[] {
  return [...players]
    .sort((a, b) => metricValue(b, key) - metricValue(a, key) || a.id.localeCompare(b.id))
    .slice(0, 3)
    .map((player) => player.id);
}

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[middle]!
    : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

export function worstQuartileMean(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const count = Math.max(1, Math.ceil(sorted.length / 4));
  return sorted.slice(0, count).reduce((sum, value) => sum + value, 0) / count;
}

function quantile(sorted: number[], part: number): number {
  const position = (sorted.length - 1) * part;
  const lower = Math.floor(position);
  const fraction = position - lower;
  if (lower + 1 >= sorted.length) return sorted[lower]!;
  return sorted[lower]! + (sorted[lower + 1]! - sorted[lower]!) * fraction;
}

/**
 * Положительный максимум сохраняется полностью. Нижний экстремальный хвост
 * ограничивается межквартильным правилом, нулевая линия остаётся в масштабе.
 */
export function metricYDomain(values: number[]): [number, number] {
  const clean = values.filter(Number.isFinite);
  if (!clean.length) return [0, 1];
  const sorted = [...clean].sort((a, b) => a - b);
  const maximum = sorted[sorted.length - 1]!;
  const q1 = quantile(sorted, 0.25);
  const q3 = quantile(sorted, 0.75);
  const lowerFence = q1 - 1.5 * (q3 - q1);
  const minimum = Math.min(0, Math.max(sorted[0]!, lowerFence));
  const padding = (maximum - minimum) * 0.08 || 1;
  return [Math.floor(minimum - padding), Math.ceil(maximum + padding)];
}

export function formatMetric(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}
