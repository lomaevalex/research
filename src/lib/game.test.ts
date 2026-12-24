import { describe, expect, it } from "vitest";

import { CENTER_INDEX, generateBoard } from "./board";
import { DEFAULT_CONFIG, ZERO_MOVES_ERROR, formatInterval, planIntervals, validateConfig } from "./game";
import { createRng } from "./prng";

const SEEDS = Array.from({ length: 60 }, (_, i) => i + 1);

function plan(seed: number) {
  const rng = createRng(seed);
  const board = generateBoard(rng);
  return { board, intervals: planIntervals(board, CENTER_INDEX, rng) };
}

describe("раскладка интервалов", () => {
  it("RS-BOARD-009: одно зерно — одна раскладка интервалов", () => {
    expect([...plan(77).intervals]).toEqual([...plan(77).intervals]);
    expect([...plan(77).intervals]).not.toEqual([...plan(78).intervals]);
  });

  it("RS-SCORE-007: интервалы рассчитаны заранее для всех клеток, кроме центра", () => {
    for (const seed of SEEDS) {
      const { intervals } = plan(seed);
      expect(intervals.size).toBe(80);
      expect(intervals.has(CENTER_INDEX)).toBe(false);
    }
  });

  it("RS-SCORE-005: широкий интервал — 10 значений в −10…10 и содержит значение клетки", () => {
    for (const seed of SEEDS) {
      const { board, intervals } = plan(seed);
      for (const [index, { wide }] of intervals) {
        expect(wide.hi - wide.lo).toBe(9);
        expect(wide.lo).toBeGreaterThanOrEqual(-10);
        expect(wide.hi).toBeLessThanOrEqual(10);
        expect(board[index]).toBeGreaterThanOrEqual(wide.lo);
        expect(board[index]).toBeLessThanOrEqual(wide.hi);
      }
    }
  });

  it("RS-SCORE-006: узкий интервал — 5 значений внутри широкого и содержит значение клетки", () => {
    for (const seed of SEEDS) {
      const { board, intervals } = plan(seed);
      for (const [index, { wide, narrow }] of intervals) {
        expect(narrow.hi - narrow.lo).toBe(4);
        expect(narrow.lo).toBeGreaterThanOrEqual(wide.lo);
        expect(narrow.hi).toBeLessThanOrEqual(wide.hi);
        expect(board[index]).toBeGreaterThanOrEqual(narrow.lo);
        expect(board[index]).toBeLessThanOrEqual(narrow.hi);
      }
    }
  });

  it("RS-SCORE-008: квоты не дают крайним широким интервалам забрать поле", () => {
    for (const seed of SEEDS) {
      const counts = new Map<string, number>();
      for (const { wide } of plan(seed).intervals.values()) {
        const key = formatInterval(wide);
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
      // 80 клеток на 12 широких интервалов: без квот крайние получали бы по 20+.
      expect(Math.max(...counts.values())).toBeLessThanOrEqual(14);
    }
  });
});

describe("параметры партии", () => {
  it("RS-MOVE-002: параметры по умолчанию 3 / 1 / 20 допустимы", () => {
    expect(DEFAULT_CONFIG).toEqual({ researchMoves: 3, developmentMoves: 1, gameLength: 20 });
    expect(validateConfig(DEFAULT_CONFIG)).toBeNull();
  });

  it("RS-MOVE-014: 0 исследований и 0 разработок одновременно запрещены, один ноль допустим", () => {
    expect(validateConfig({ researchMoves: 0, developmentMoves: 0, gameLength: 20 })).toBe(ZERO_MOVES_ERROR);
    expect(validateConfig({ researchMoves: 0, developmentMoves: 1, gameLength: 20 })).toBeNull();
    expect(validateConfig({ researchMoves: 2, developmentMoves: 0, gameLength: 20 })).toBeNull();
  });

  it("RS-MOVE-002: значения вне границ отклоняются", () => {
    expect(validateConfig({ researchMoves: 10, developmentMoves: 1, gameLength: 20 })).not.toBeNull();
    expect(validateConfig({ researchMoves: 3, developmentMoves: -1, gameLength: 20 })).not.toBeNull();
    expect(validateConfig({ researchMoves: 3, developmentMoves: 1, gameLength: 41 })).not.toBeNull();
    expect(validateConfig({ researchMoves: 3, developmentMoves: 1, gameLength: 14 })).not.toBeNull();
  });
});
