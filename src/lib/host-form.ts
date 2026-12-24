/**
 * Чистые функции экрана ведущего: подпись счётчика, разбор числовых полей
 * лобби и состав экрана по фазе. Без React и сети.
 */
import { ZERO_MOVES_ERROR, validateConfig, type GameConfig } from "./game";

export type HostPhase = "lobby" | "playing" | "finished";

/** Подпись под счётчиком лобби: «1 участник», «2 участника», «5 участников». */
export function participantsLabel(count: number): string {
  const n = Math.abs(Math.trunc(count));
  const lastTwo = n % 100;
  const last = n % 10;
  if (lastTwo >= 11 && lastTwo <= 14) return "участников";
  if (last === 1) return "участник";
  if (last >= 2 && last <= 4) return "участника";
  return "участников";
}

/**
 * Значение числового поля лобби. Приводится к границам, когда поле теряет
 * фокус и при старте, а не после каждой цифры; пустое или нечисловое — минимум.
 */
export function clampField(raw: string, min: number, max: number): number {
  const text = raw.trim();
  const value = Number(text);
  if (text === "" || !Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

export const CONFIG_FIELDS = [
  { key: "researchMoves", label: "Исследований в цикле", min: 0, max: 9 },
  { key: "developmentMoves", label: "Разработок в цикле", min: 0, max: 9 },
  { key: "gameLength", label: "Циклов", min: 15, max: 40 },
] as const;

export type ConfigForm = Record<keyof GameConfig, string>;

export const DEFAULT_FORM: ConfigForm = { researchMoves: "3", developmentMoves: "1", gameLength: "20" };

/** Параметры партии из текста полей лобби. */
export function formToConfig(form: ConfigForm): GameConfig {
  const config = { researchMoves: 0, developmentMoves: 0, gameLength: 15 };
  for (const field of CONFIG_FIELDS) config[field.key] = clampField(form[field.key], field.min, field.max);
  return config;
}

/** Подсказка ведущему, когда заданы 0 исследований и 0 разработок. */
export const ZERO_MOVES_HINT =
  "Задайте хотя бы одно исследование или одну разработку в цикле: партию с двумя нулями запустить нельзя.";

/** Почему нельзя начать игру с такими параметрами; null — можно. */
export function startBlockReason(config: GameConfig): string | null {
  const invalid = validateConfig(config);
  if (!invalid) return null;
  return invalid === ZERO_MOVES_ERROR ? ZERO_MOVES_HINT : invalid;
}

export type HostBlock = "lobby" | "charts" | "lateQr" | "results";

/** Блоки экрана ведущего сверху вниз. На итогах таблица стоит сразу под графиками. */
export function hostBlocks(phase: HostPhase): HostBlock[] {
  if (phase === "lobby") return ["lobby"];
  return phase === "playing" ? ["charts", "lateQr"] : ["charts", "results"];
}
