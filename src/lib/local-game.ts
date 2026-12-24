/**
 * Клиентская обёртка над чистой логикой игры: сериализация сессии для
 * localStorage и подсчёт очков по циклам для отчёта ведущему.
 */
import { CENTER_INDEX } from "./board";
import type { CycleMetric } from "./analytics";
import type { GameConfig } from "./game";
import { createSession, type Session } from "./game-store";

type Saved = Omit<Session, "researched" | "developed" | "intervals"> & {
  researched: [number, unknown][];
  developed: [number, unknown][];
  intervals: [number, unknown][];
};

export function newLocalSession(config?: GameConfig, seed?: number): Session {
  return createSession(`local_${Date.now().toString(36)}`, config, seed);
}

export function serializeSession(s: Session): string {
  const saved: Saved = {
    ...s,
    researched: [...s.researched],
    developed: [...s.developed],
    intervals: [...s.intervals],
  };
  return JSON.stringify(saved);
}

export function deserializeSession(raw: string | null): Session | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Saved;
    if (!Array.isArray(v.board) || v.board.length !== 81) return null;
    return {
      ...v,
      seed: typeof v.seed === "number" ? v.seed : null,
      researched: new Map(v.researched as never),
      developed: new Map(v.developed as never),
      intervals: new Map(v.intervals as never),
    } as Session;
  } catch {
    return null;
  }
}

/** Очки за каждый завершённый цикл. */
export function cycleScores(s: Session): number[] {
  const done = Math.min(s.cycle - 1, s.config.gameLength);
  const out = Array.from({ length: Math.max(0, done) }, () => 0);
  for (const h of s.history) if (h.cycle <= done) out[h.cycle - 1]! += h.points;
  return out;
}

export const isFinished = (s: Session) => s.cycle > s.config.gameLength;

/** Агрегированный снимок без скрытых значений поля для аналитики ведущего. */
export function sessionMetric(s: Session): CycleMetric {
  const cycle = Math.max(1, Math.min(s.config.gameLength, s.lastActionCycle || s.cycle));
  const researched = new Set([...s.researched.keys(), ...s.developed.keys()]).size;
  const active = [...s.developed.entries()].filter(
    ([index, feature]) => index !== CENTER_INDEX && !feature.removed,
  );
  const demand = active.length
    ? active.reduce((sum, [, feature]) => sum + feature.value, 0) / active.length
    : 0;
  const researchInCycle = s.cycle === cycle ? s.researchUsed : s.config.researchMoves;
  return {
    cycle,
    profit: s.score,
    researched,
    demand,
    researchCost: (cycle - 1) * s.config.researchMoves + researchInCycle,
  };
}
