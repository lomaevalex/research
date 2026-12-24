import { describe, expect, it } from "vitest";

import {
  CELL_COUNT,
  CENTER_INDEX,
  MAX_FORKS,
  boardStats,
  cellName,
  generateBoard,
  neighborsOf,
  validateBoard,
} from "./board";
import { createRng } from "./prng";

const SEEDS = Array.from({ length: 150 }, (_, i) => i + 1);
const boardOf = (seed: number) => generateBoard(createRng(seed));

describe("генерация поля", () => {
  it("RS-BOARD-009: одно зерно — одно поле, разные зёрна — разные поля", () => {
    expect(boardOf(2024)).toEqual(boardOf(2024));
    expect(boardOf(2024)).not.toEqual(boardOf(2025));
    expect(new Set(SEEDS.map((seed) => boardOf(seed).join(","))).size).toBe(SEEDS.length);
  });

  it("RS-BOARD-009: поле зерна 2024 совпадает с эталоном", () => {
    expect(boardOf(2024)).toEqual(GOLDEN_2024);
  });

  it("RS-BOARD-001: поле 9 × 9, координаты A1…I9, центр E5", () => {
    expect(boardOf(1)).toHaveLength(CELL_COUNT);
    expect(cellName(0)).toBe("A1");
    expect(cellName(CENTER_INDEX)).toBe("E5");
    expect(cellName(80)).toBe("I9");
  });

  it("RS-BOARD-002, RS-BOARD-003: единственный ноль в E5, +1…+10 по три раза, −1…−10 по пять", () => {
    for (const seed of SEEDS) {
      const board = boardOf(seed);
      expect(board[CENTER_INDEX]).toBe(0);
      const stats = boardStats(board);
      expect(stats.positives).toBe(30);
      expect(stats.negatives).toBe(50);
      for (const { value, count } of stats.counts) {
        expect(count).toBe(value === 0 ? 1 : value > 0 ? 3 : 5);
      }
    }
  });

  it("RS-BOARD-004, RS-BOARD-005, RS-BOARD-006: фигура связна, без клеток с 4 соседями, развилок не больше пяти", () => {
    for (const seed of SEEDS) {
      const board = boardOf(seed);
      const positive = new Set(board.flatMap((value, index) => (value > 0 ? [index] : [])));
      const seen = new Set<number>();
      const queue = [[...positive][0]!];
      while (queue.length) {
        const current = queue.pop()!;
        if (seen.has(current)) continue;
        seen.add(current);
        for (const n of neighborsOf(current)) if (positive.has(n) && !seen.has(n)) queue.push(n);
      }
      expect(seen.size).toBe(30);
      const stats = boardStats(board);
      expect(stats.degrees[4]).toBe(0);
      expect(stats.degrees[3]).toBeLessThanOrEqual(MAX_FORKS);
    }
  });

  it("RS-BOARD-007: фигура начинается в кольце 3 × 3 вокруг центра", () => {
    const ring = [30, 31, 32, 39, 41, 48, 49, 50];
    for (const seed of SEEDS) {
      const board = boardOf(seed);
      expect(ring.some((index) => board[index]! > 0)).toBe(true);
    }
  });

  it("RS-BOARD-008: выданное поле проходит автоматическую проверку, испорченное — нет", () => {
    for (const seed of SEEDS) expect(validateBoard(boardOf(seed))).toEqual({ valid: true, errors: [] });
    const broken = boardOf(1);
    broken[0] = 0;
    expect(validateBoard(broken).valid).toBe(false);
    expect(validateBoard([1, 2, 3]).valid).toBe(false);
  });
});

const GOLDEN_2024: number[] = [
  -10, -5, -7, -7, -5, -6, -6, -6, -4,
  -3, -8, -2, -10, -10, -4, -9, -8, -3,
  -2, -7, -4, -6, -9, -7, -1, -10, -9,
  4, -2, -4, -5, 7, 10, 1, -3, -8,
  10, -5, -5, -1, 0, -1, 5, -8, -4,
  2, 2, -3, -7, 9, 9, 5, 2, -8,
  -6, 4, 1, 6, 1, -10, -9, 8, 8,
  -9, -1, 3, -2, 6, 6, 4, -1, 10,
  7, 9, 3, 3, -3, 5, -2, 7, 8,
];
