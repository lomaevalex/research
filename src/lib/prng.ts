/**
 * Единственный источник игровой случайности (ADR-0015).
 * Одно зерно всегда даёт одну и ту же последовательность, поэтому поле и
 * раскладку интервалов можно воспроизвести. Модуль чистый: без DOM и сети.
 */

/** Генератор случайных чисел в диапазоне [0, 1). */
export type Rng = () => number;

/** Mulberry32: быстрый детерминированный генератор на 32-битном зерне. */
export function createRng(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Случайное зерно новой партии (32 бита). */
export function randomSeed(): number {
  const buffer = new Uint32Array(1);
  crypto.getRandomValues(buffer);
  return buffer[0]!;
}

/** Целое от 0 до `count − 1`. */
export function randomIndex(rng: Rng, count: number): number {
  return Math.floor(rng() * count);
}
