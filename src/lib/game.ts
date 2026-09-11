/**
 * Общие типы и чистая логика одиночной игры Hypothesis Research.
 * Модуль не содержит DOM и может выполняться на сервере.
 */

import { CENTER_INDEX, cellName, neighborsOf } from "./board";

export type GameConfig = {
  researchMoves: number;
  developmentMoves: number;
  gameLength: number;
};

export const DEFAULT_CONFIG: GameConfig = {
  researchMoves: 3,
  developmentMoves: 1,
  gameLength: 20,
};

/** Проверка параметров игры (пригодится в будущей админке). */
export function validateConfig(config: GameConfig): string | null {
  const { researchMoves, developmentMoves, gameLength } = config;
  if (!Number.isInteger(researchMoves) || researchMoves < 0 || researchMoves > 9) {
    return "research_moves должен быть целым от 0 до 9";
  }
  if (!Number.isInteger(developmentMoves) || developmentMoves < 0 || developmentMoves > 9) {
    return "development_moves должен быть целым от 0 до 9";
  }
  if (researchMoves === 0 && developmentMoves === 0) {
    return "research_moves и development_moves не могут быть нулевыми одновременно";
  }
  if (!Number.isInteger(gameLength) || gameLength < 15 || gameLength > 40) {
    return "game_length должен быть целым от 15 до 40";
  }
  return null;
}

export type Phase = "research" | "development" | "finished";

export type Interval = { lo: number; hi: number };

/** Публичное представление клетки: скрытых значений здесь нет. */
export type PublicCell =
  | { index: number; kind: "researched"; depth: 1 | 2; interval: Interval }
  | { index: number; kind: "developed"; value: number };

export type HistoryEntry = {
  cycle: number;
  index: number;
  cell: string;
  points: number;
  total: number;
};

export type PublicState = {
  playerId: string;
  config: GameConfig;
  cycle: number;
  phase: Phase;
  researchLeft: number;
  developmentLeft: number;
  score: number;
  /** Номер следующего хода: используется для защиты от повторного «Релиза». */
  moveSeq: number;
  history: HistoryEntry[];
  cells: PublicCell[];
  centerIndex: number;
  /** Полное поле: отдаётся только после завершения игры. */
  revealed?: number[] | null;
};

export const CENTER = CENTER_INDEX;

export function isAdjacentToAny(index: number, set: Iterable<number>): boolean {
  const neighbors = new Set(neighborsOf(index));
  for (const i of set) if (neighbors.has(i)) return true;
  return false;
}

export function describeCell(index: number) {
  return cellName(index);
}

/**
 * Случайный интервал ширины `width`, содержащий `value` и лежащий в −10…10.
 * Позиция выбирается равномерно по ВСЕМУ допустимому диапазону, а затем при
 * необходимости минимально сдвигается, чтобы накрыть значение. Благодаря этому
 * по интервалу почти нельзя угадать знак значения.
 */
export function randomInterval(value: number, width: number, within?: Interval): Interval {
  let loMin = -10;
  let loMax = 10 - width + 1;

  if (within) {
    const clampedMin = Math.max(loMin, within.lo);
    const clampedMax = Math.min(loMax, within.hi - width + 1);
    if (clampedMin <= clampedMax) {
      loMin = clampedMin;
      loMax = clampedMax;
    }
  }

  let lo = loMin + Math.floor(Math.random() * (loMax - loMin + 1));
  // Минимальный сдвиг, чтобы интервал содержал значение.
  if (lo > value) lo = value;
  else if (lo + width - 1 < value) lo = value - width + 1;
  lo = Math.max(-10, Math.min(lo, 10 - width + 1));
  return { lo, hi: lo + width - 1 };
}

export function formatInterval(interval: Interval) {
  return `(${interval.lo}:${interval.hi})`;
}
