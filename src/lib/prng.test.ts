import { describe, expect, it } from "vitest";

import { createRng, randomIndex, randomSeed } from "./prng";

describe("seeded PRNG", () => {
  it("RS-BOARD-009: одно зерно даёт одну и ту же последовательность", () => {
    const a = createRng(12345);
    const b = createRng(12345);
    const first = Array.from({ length: 20 }, () => a());
    const second = Array.from({ length: 20 }, () => b());
    expect(first).toEqual(second);
    expect(first.every((value) => value >= 0 && value < 1)).toBe(true);
  });

  it("RS-BOARD-009: разные зёрна дают разные последовательности", () => {
    const a = createRng(1);
    const b = createRng(2);
    expect(Array.from({ length: 5 }, () => a())).not.toEqual(Array.from({ length: 5 }, () => b()));
  });

  it("RS-BOARD-009: randomIndex остаётся в границах, зерно партии — 32-битное целое", () => {
    const rng = createRng(7);
    for (let i = 0; i < 500; i += 1) {
      const index = randomIndex(rng, 9);
      expect(index).toBeGreaterThanOrEqual(0);
      expect(index).toBeLessThan(9);
    }
    const seed = randomSeed();
    expect(Number.isInteger(seed)).toBe(true);
    expect(seed).toBeGreaterThanOrEqual(0);
    expect(seed).toBeLessThanOrEqual(0xffffffff);
  });
});
