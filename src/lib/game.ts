/**
 * Общие типы и чистая логика игры Hypothesis Research.
 * Модуль не содержит DOM; случайность — только через генератор с зерном.
 */

import { cellName, neighborsOf } from "./board";
import { randomIndex, type Rng } from "./prng";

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

/** Текст отказа для партии без исследований и без разработок (RS-MOVE-014). */
export const ZERO_MOVES_ERROR = "Исследований и разработок в цикле не может быть 0 одновременно";

/** Проверка параметров игры: вызывается сервером при старте комнаты. */
export function validateConfig(config: GameConfig): string | null {
  const { researchMoves, developmentMoves, gameLength } = config;
  if (!Number.isInteger(researchMoves) || researchMoves < 0 || researchMoves > 9) {
    return "research_moves должен быть целым от 0 до 9";
  }
  if (!Number.isInteger(developmentMoves) || developmentMoves < 0 || developmentMoves > 9) {
    return "development_moves должен быть целым от 0 до 9";
  }
  if (researchMoves === 0 && developmentMoves === 0) {
    return ZERO_MOVES_ERROR;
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
  | { index: number; kind: "developed"; value: number; removed: boolean };

export type HistoryAction = "develop" | "remove" | "redevelop";

export const ACTION_LABEL: Record<HistoryAction, string> = {
  develop: "Разработка",
  remove: "Удаление",
  redevelop: "Повторная разработка",
};

export type HistoryEntry = {
  cycle: number;
  index: number;
  cell: string;
  action: HistoryAction;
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
  /** Текущее место доступно только игроку многопользовательской сессии. */
  rank?: number;
  playerCount?: number;
};

export function isAdjacentToAny(index: number, set: Iterable<number>): boolean {
  const neighbors = new Set(neighborsOf(index));
  for (const i of set) if (neighbors.has(i)) return true;
  return false;
}

export function describeCell(index: number) {
  return cellName(index);
}

/** Все интервалы ширины `width`, лежащие в −10…10. */
function allIntervals(width: number): Interval[] {
  const out: Interval[] = [];
  for (let lo = -10; lo + width - 1 <= 10; lo += 1) out.push({ lo, hi: lo + width - 1 });
  return out;
}

function contains(interval: Interval, value: number) {
  return value >= interval.lo && value <= interval.hi;
}

function inside(inner: Interval, outer: Interval) {
  return inner.lo >= outer.lo && inner.hi <= outer.hi;
}

function key(interval: Interval) {
  return `${interval.lo}:${interval.hi}`;
}

/**
 * Случайный интервал ширины `width`, содержащий `value` и лежащий в −10…10.
 * Оставлен для точечных случаев; основная раздача идёт через `planIntervals`.
 */
export function randomInterval(rng: Rng, value: number, width: number, within?: Interval): Interval {
  const loBound = Math.max(-10, within?.lo ?? -10);
  const hiBound = Math.min(10, within?.hi ?? 10);
  const loMin = Math.max(loBound, value - width + 1);
  const loMax = Math.min(hiBound - width + 1, value);
  if (loMin > loMax) {
    const lo = Math.max(-10, Math.min(value, 10 - width + 1));
    return { lo, hi: lo + width - 1 };
  }
  const lo = loMin + randomIndex(rng, loMax - loMin + 1);
  return { lo, hi: lo + width - 1 };
}

export type CellIntervals = { wide: Interval; narrow: Interval };

/**
 * Заранее раскладывает интервалы по всем клеткам поля.
 *
 * Интервалы раздаются квотами: клетки перебираются в случайном порядке, и
 * каждой достаётся тот из подходящих интервалов, который пока выдан реже
 * других. Это выравнивает распределение — иначе крайние интервалы (−10:−1)
 * и (1:10) выпадали бы в несколько раз чаще средних, потому что у крайних
 * значений почти нет альтернатив.
 *
 * Раскладка полностью определяется состоянием генератора `rng`.
 */
export function planIntervals(
  board: number[],
  centerIndex: number,
  rng: Rng,
): Map<number, CellIntervals> {
  const wideOptions = allIntervals(10);
  const narrowOptions = allIntervals(5);
  const wideUsed = new Map<string, number>(wideOptions.map((i) => [key(i), 0]));
  const narrowUsed = new Map<string, number>(narrowOptions.map((i) => [key(i), 0]));

  const order: number[] = [];
  for (let i = 0; i < board.length; i += 1) if (i !== centerIndex) order.push(i);
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = randomIndex(rng, i + 1);
    const tmp = order[i]!;
    order[i] = order[j]!;
    order[j] = tmp;
  }

  const leastUsed = (options: Interval[], used: Map<string, number>): Interval => {
    let best = Infinity;
    const pool: Interval[] = [];
    for (const option of options) {
      const count = used.get(key(option)) ?? 0;
      if (count < best) {
        best = count;
        pool.length = 0;
        pool.push(option);
      } else if (count === best) {
        pool.push(option);
      }
    }
    const chosen = pool[randomIndex(rng, pool.length)]!;
    used.set(key(chosen), (used.get(key(chosen)) ?? 0) + 1);
    return chosen;
  };

  const result = new Map<number, CellIntervals>();
  for (const index of order) {
    const value = board[index]!;
    const wide = leastUsed(
      wideOptions.filter((i) => contains(i, value)),
      wideUsed,
    );
    const narrowCandidates = narrowOptions.filter((i) => contains(i, value) && inside(i, wide));
    const narrow =
      narrowCandidates.length > 0 ? leastUsed(narrowCandidates, narrowUsed) : randomInterval(rng, value, 5, wide);
    result.set(index, { wide, narrow });
  }
  return result;
}


export function formatInterval(interval: Interval) {
  return `(${interval.lo}:${interval.hi})`;
}
