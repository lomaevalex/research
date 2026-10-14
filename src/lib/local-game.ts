/**
 * Клиентская обёртка над чистой логикой игры: сериализация сессии для
 * localStorage и подсчёт очков по циклам для отчёта ведущему.
 */
import type { GameConfig } from "./game";
import { createSession, type Session } from "./game-store";

type Saved = Omit<Session, "researched" | "developed" | "intervals"> & {
  researched: [number, unknown][];
  developed: [number, unknown][];
  intervals: [number, unknown][];
};

export function newLocalSession(config?: GameConfig): Session {
  return createSession(`local_${Date.now().toString(36)}`, config);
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
