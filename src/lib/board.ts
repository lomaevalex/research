/**
 * Генератор и валидатор поля игры Hypothesis Research.
 *
 * Модуль полностью чистый (без DOM и браузерных API). Вся случайность идёт
 * через переданный генератор с зерном (ADR-0015): одно зерно — одно поле.
 */

import { randomIndex, type Rng } from "./prng";

export const GRID_SIZE = 9;
export const CELL_COUNT = GRID_SIZE * GRID_SIZE;

/** Центр поля E5: строка E (индекс 4), столбец 5 (индекс 4). */
export const CENTER_ROW = 4;
export const CENTER_COL = 4;
export const CENTER_INDEX = CENTER_ROW * GRID_SIZE + CENTER_COL;

export const POSITIVE_MAX = 10;
/** Каждое значение +1…+10 встречается ровно 3 раза. */
export const POSITIVE_PER_VALUE = 3;
/** Каждое значение −1…−10 встречается ровно 5 раз. */
export const NEGATIVE_PER_VALUE = 5;
export const POSITIVE_COUNT = POSITIVE_MAX * POSITIVE_PER_VALUE; // 30
export const NEGATIVE_COUNT = POSITIVE_MAX * NEGATIVE_PER_VALUE; // 50

/** Вероятность разрешить развилку (клетку с 3 положительными соседями). */
const FORK_CHANCE = 0.18;
/** Максимум клеток с 3 положительными соседями в фигуре. */
export const MAX_FORKS = 5;
/** Вероятность разрешить примыкание к двум клеткам сразу (замыкание петли). */
const LOOP_CHANCE = 0.02;

export type Board = number[];

export type ValidationResult = {
  valid: boolean;
  errors: string[];
};

export type BoardStats = {
  /** Счётчики значений от −10 до +10 включительно. */
  counts: { value: number; count: number }[];
  /** Сколько положительных клеток имеют 1, 2, 3 или 4 положительных соседа. */
  degrees: Record<1 | 2 | 3 | 4, number>;
  positives: number;
  negatives: number;
};

export function rowOf(index: number) {
  return Math.floor(index / GRID_SIZE);
}

export function colOf(index: number) {
  return index % GRID_SIZE;
}

/** Строки — буквы A–I, столбцы — числа 1–9. Центр — «E5». */
export function cellName(index: number) {
  return `${String.fromCharCode(65 + rowOf(index))}${colOf(index) + 1}`;
}

export function isCenter(index: number) {
  return index === CENTER_INDEX;
}

const STEPS = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
] as const;

export function neighborsOf(index: number): number[] {
  const r = rowOf(index);
  const c = colOf(index);
  const out: number[] = [];
  for (const [dr, dc] of STEPS) {
    const nr = r + dr;
    const nc = c + dc;
    if (nr >= 0 && nr < GRID_SIZE && nc >= 0 && nc < GRID_SIZE) {
      out.push(nr * GRID_SIZE + nc);
    }
  }
  return out;
}

function shuffle<T>(items: T[], rng: Rng): T[] {
  const arr = items.slice();
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = randomIndex(rng, i + 1);
    const a = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = a;
  }
  return arr;
}

function pick<T>(items: T[], rng: Rng): T {
  return items[randomIndex(rng, items.length)]!;
}

/** Восемь клеток центрального квадрата 3 × 3 вокруг E5. */
function centerRing(): number[] {
  const out: number[] = [];
  for (let dr = -1; dr <= 1; dr += 1) {
    for (let dc = -1; dc <= 1; dc += 1) {
      if (dr === 0 && dc === 0) continue;
      out.push((CENTER_ROW + dr) * GRID_SIZE + (CENTER_COL + dc));
    }
  }
  return out;
}

/**
 * Выращивает связную фигуру из 30 положительных клеток.
 * Возвращает null, если попытка зашла в тупик — вызывающий код повторит.
 */
function growPositiveTree(rng: Rng): Set<number> | null {
  const positives = new Set<number>();
  const degree = new Map<number, number>();

  const addCell = (index: number) => {
    positives.add(index);
    let own = 0;
    for (const n of neighborsOf(index)) {
      if (positives.has(n) && n !== index) {
        own += 1;
        degree.set(n, (degree.get(n) ?? 0) + 1);
      }
    }
    degree.set(index, own);
  };

  addCell(pick(centerRing(), rng));

  let guard = 0;
  let forkCount = 0; // сколько клеток уже имеют 3 положительных соседа
  while (positives.size < POSITIVE_COUNT) {
    guard += 1;
    if (guard > 5000) return null;

    /** Продолжение ветки: родитель пока имеет одного соседа. */
    const extend: number[] = [];
    /** Новая развилка: родитель получит третьего соседа. */
    const forks: number[] = [];
    /** Замыкание петли: клетка примыкает сразу к двум клеткам фигуры. */
    const loops: number[] = [];
    const seen = new Set<number>();

    for (const cell of positives) {
      for (const candidate of neighborsOf(cell)) {
        if (seen.has(candidate)) continue;
        seen.add(candidate);
        if (positives.has(candidate) || isCenter(candidate)) continue;

        const parents = neighborsOf(candidate).filter((n) => positives.has(n));
        if (parents.length === 0) continue;
        // Ни одна клетка не должна получить 4 положительных соседа.
        if (parents.some((n) => (degree.get(n) ?? 0) + 1 >= 4)) continue;

        if (parents.length === 1) {
          const parentDegree = degree.get(parents[0]!) ?? 0;
          if (parentDegree <= 1) extend.push(candidate);
          else if (parentDegree === 2) forks.push(candidate);
        } else if (parents.length === 2) {
          loops.push(candidate);
        }
      }
    }

    const canFork = forkCount < MAX_FORKS && forks.length > 0;
    let pool: number[] = [];
    if (loops.length > 0 && rng() < LOOP_CHANCE) {
      pool = loops;
    } else if (canFork && (extend.length === 0 || rng() < FORK_CHANCE)) {
      pool = forks;
      forkCount += 1;
    } else if (extend.length > 0) {
      pool = extend;
    } else if (canFork) {
      pool = forks;
      forkCount += 1;
    }

    if (pool.length === 0) return null;
    addCell(pick(pool, rng));
  }


  return positives;
}

function fillValues(positives: Set<number>, rng: Rng): Board {
  const board: Board = new Array(CELL_COUNT).fill(0);

  const positiveValues: number[] = [];
  const negativeValues: number[] = [];
  for (let v = 1; v <= POSITIVE_MAX; v += 1) {
    for (let k = 0; k < POSITIVE_PER_VALUE; k += 1) positiveValues.push(v);
    for (let k = 0; k < NEGATIVE_PER_VALUE; k += 1) negativeValues.push(-v);
  }

  const shuffledPositive = shuffle(positiveValues, rng);
  const shuffledNegative = shuffle(negativeValues, rng);

  let pi = 0;
  let ni = 0;
  for (let i = 0; i < CELL_COUNT; i += 1) {
    if (isCenter(i)) {
      board[i] = 0;
    } else if (positives.has(i)) {
      board[i] = shuffledPositive[pi++]!;
    } else {
      board[i] = shuffledNegative[ni++]!;
    }
  }

  return board;
}

/** Полная автоматическая проверка сгенерированного поля. */
export function validateBoard(board: Board): ValidationResult {
  const errors: string[] = [];

  if (board.length !== CELL_COUNT) {
    return { valid: false, errors: [`Поле не 9 × 9 (клеток: ${board.length})`] };
  }

  const zeros = board.reduce<number[]>((acc, v, i) => (v === 0 ? [...acc, i] : acc), []);
  if (zeros.length !== 1) errors.push(`Нулей на поле: ${zeros.length}, ожидается 1`);
  else if (zeros[0] !== CENTER_INDEX) errors.push(`Ноль стоит в ${cellName(zeros[0]!)}, а не в E5`);

  for (let v = 1; v <= POSITIVE_MAX; v += 1) {
    const plus = board.filter((x) => x === v).length;
    if (plus !== POSITIVE_PER_VALUE) {
      errors.push(`Значений +${v}: ${plus}, ожидается ${POSITIVE_PER_VALUE}`);
    }
    const minus = board.filter((x) => x === -v).length;
    if (minus !== NEGATIVE_PER_VALUE) {
      errors.push(`Значений −${v}: ${minus}, ожидается ${NEGATIVE_PER_VALUE}`);
    }
  }

  const positives = board.reduce<number[]>((acc, v, i) => (v > 0 ? [...acc, i] : acc), []);
  if (positives.length !== POSITIVE_COUNT) {
    errors.push(`Положительных клеток: ${positives.length}, ожидается ${POSITIVE_COUNT}`);
  }

  if (positives.length > 0) {
    const positiveSet = new Set(positives);
    const seen = new Set<number>([positives[0]!]);
    const queue = [positives[0]!];
    while (queue.length > 0) {
      const cur = queue.pop()!;
      for (const n of neighborsOf(cur)) {
        if (positiveSet.has(n) && !seen.has(n)) {
          seen.add(n);
          queue.push(n);
        }
      }
    }
    if (seen.size !== positives.length) {
      errors.push(`Положительные клетки не связны: отдельных клеток ${positives.length - seen.size}`);
    }

    const overloaded = positives.filter(
      (i) => neighborsOf(i).filter((n) => positiveSet.has(n)).length >= 4,
    );
    if (overloaded.length > 0) {
      errors.push(`Клетки с 4 положительными соседями: ${overloaded.map(cellName).join(", ")}`);
    }

    const forks = positives.filter(
      (i) => neighborsOf(i).filter((n) => positiveSet.has(n)).length === 3,
    );
    if (forks.length > MAX_FORKS) {
      errors.push(`Клеток с 3 положительными соседями: ${forks.length}, максимум ${MAX_FORKS}`);
    }
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Генерирует поле и возвращает только прошедшее автоматическую валидацию.
 * Результат полностью определяется состоянием генератора `rng`.
 */
export function generateBoard(rng: Rng, maxAttempts = 200): Board {
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const positives = growPositiveTree(rng);
    if (!positives) continue;
    const board = fillValues(positives, rng);
    if (validateBoard(board).valid) return board;
  }
  throw new Error("Не удалось сгенерировать валидное поле");
}

export function boardStats(board: Board): BoardStats {
  const counts: { value: number; count: number }[] = [];
  for (let v = -POSITIVE_MAX; v <= POSITIVE_MAX; v += 1) {
    counts.push({ value: v, count: board.filter((x) => x === v).length });
  }

  const positiveSet = new Set(board.reduce<number[]>((acc, v, i) => (v > 0 ? [...acc, i] : acc), []));
  const degrees: Record<1 | 2 | 3 | 4, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
  for (const i of positiveSet) {
    const d = neighborsOf(i).filter((n) => positiveSet.has(n)).length;
    if (d >= 1 && d <= 4) degrees[d as 1 | 2 | 3 | 4] += 1;
  }

  return {
    counts,
    degrees,
    positives: positiveSet.size,
    negatives: board.filter((v) => v < 0).length,
  };
}
