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
 * Равномерно выбирается один из ВСЕХ допустимых интервалов, содержащих
 * значение (для ширины 10 и значения 3 это от (−6:3) до (1:10)). Благодаря
 * этому значение не прилипает к краю интервала.
 * Если задан `within`, интервал дополнительно обязан целиком входить в него —
 * так углублённое исследование не выдаёт подсказок за пределами широкого
 * интервала.
 */
export function randomInterval(value: number, width: number, within?: Interval): Interval {
  const loBound = Math.max(-10, within?.lo ?? -10);
  const hiBound = Math.min(10, within?.hi ?? 10);

  // lo должен удовлетворять: loBound <= lo <= hiBound - width + 1
  // и lo <= value <= lo + width - 1.
  const loMin = Math.max(loBound, value - width + 1);
  const loMax = Math.min(hiBound - width + 1, value);

  if (loMin > loMax) {
    // Нет интервала, целиком входящего в within и содержащего значение
    // (теоретически невозможно, т.к. within сам содержит value).
    // Откат: минимальный интервал вокруг значения в пределах поля.
    const lo = Math.max(-10, Math.min(value, 10 - width + 1));
    return { lo, hi: lo + width - 1 };
  }

  const lo = loMin + Math.floor(Math.random() * (loMax - loMin + 1));
  return { lo, hi: lo + width - 1 };
}

export function formatInterval(interval: Interval) {
  return `(${interval.lo}:${interval.hi})`;
}
