import { describe, expect, it } from "vitest";
import {
  median,
  metricYDomain,
  topMetricPlayerIds,
  worstQuartileMean,
  type MetricPlayer,
} from "./analytics";

const player = (id: string, profit: number, demand: number): MetricPlayer => ({
  id,
  cycleScores: [profit],
  total: profit,
  metrics: [{ cycle: 1, profit, researched: 1, demand, researchCost: 3 }],
});

describe("host analytics", () => {
  it("selects exactly three leaders independently for each metric", () => {
    const players = [player("a", 10, 1), player("b", 8, 9), player("c", 6, 7), player("d", 4, 5)];
    expect(topMetricPlayerIds(players, "profit")).toEqual(["a", "b", "c"]);
    expect(topMetricPlayerIds(players, "demand")).toEqual(["b", "c", "d"]);
  });

  it("clips an extreme negative tail but keeps the positive maximum", () => {
    expect(metricYDomain([-100, 10, 11, 12, 13])).toEqual([-2, 15]);
  });

  it("keeps an ordinary negative range without clipping its minimum", () => {
    expect(metricYDomain([-5, -4, -3, -2])).toEqual([-6, -1]);
  });

  it("builds a finite domain for a single value", () => {
    expect(metricYDomain([5])).toEqual([-1, 6]);
  });
});

describe("result benchmarks", () => {
  it("calculates the median for an even number of players", () => {
    expect(median([8, 2, 4, 6])).toBe(5);
  });

  it("calculates the mean of exactly the lowest 25 percent", () => {
    expect(worstQuartileMean([8, 2, 6, 4, 10, 12, 14, 16])).toBe(3);
  });
});
