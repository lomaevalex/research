/**
 * Мультиплеер «ведущий + игроки»: сессии живут в памяти одного Node.js-процесса.
 * Сервер — единственный источник истины; поля игроков независимы и скрыты.
 */

import { createSession, type Session } from "./game-store";
import { DEFAULT_CONFIG, type GameConfig, type Phase } from "./game";

export const HOST_DEFAULT_CONFIG: GameConfig = {
  researchMoves: 3,
  developmentMoves: 1,
  gameLength: 20,
};

export type Player = {
  token: string;
  publicId: string;
  rawName: string;
  displayName: string;
  joinedAt: number;
  game: Session;
};

export type HostSession = {
  code: string;
  hostToken: string;
  config: GameConfig;
  started: boolean;
  summary: boolean;
  createdAt: number;
  players: Map<string, Player>;
};

const globalKey = "__research_host_sessions__";
const sessions: Map<string, HostSession> = ((globalThis as Record<string, unknown>)[globalKey] ??=
  new Map()) as Map<string, HostSession>;

export class HostError extends Error {}

function randomToken(prefix: string) {
  return `${prefix}_${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
}

function randomCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 5; i += 1) out += alphabet[Math.floor(Math.random() * alphabet.length)];
  return out;
}

/** Проверка параметров игры по правилам ведущего. */
export function validateHostConfig(config: GameConfig): string | null {
  const { researchMoves, developmentMoves, gameLength } = config;
  if (!Number.isInteger(researchMoves) || researchMoves < 0 || researchMoves > 9) {
    return "Исследовательских ходов должно быть от 0 до 9";
  }
  if (!Number.isInteger(developmentMoves) || developmentMoves < 0 || developmentMoves > 9) {
    return "Разработческих ходов должно быть от 0 до 9";
  }
  if (researchMoves === 0 && developmentMoves === 0) {
    return "Нельзя одновременно обнулить исследования и разработки";
  }
  if (!Number.isInteger(gameLength) || gameLength < 15 || gameLength > 40) {
    return "Длина игры должна быть от 15 до 40 циклов";
  }
  if (researchMoves * gameLength > 160) {
    return "Исследований за игру не больше 160 (ходы × циклы)";
  }
  if (developmentMoves * gameLength > 80) {
    return "Разработок за игру не больше 80 (ходы × циклы)";
  }
  return null;
}

export function createHostSession(config?: Partial<GameConfig>): HostSession {
  const merged: GameConfig = { ...HOST_DEFAULT_CONFIG, ...(config ?? {}) };
  const error = validateHostConfig(merged);
  if (error) throw new HostError(error);

  let code = randomCode();
  while (sessions.has(code)) code = randomCode();

  const session: HostSession = {
    code,
    hostToken: randomToken("h"),
    config: merged,
    started: false,
    summary: false,
    createdAt: Date.now(),
    players: new Map(),
  };
  sessions.set(code, session);
  return session;
}

export function getHostSession(code?: string | null): HostSession {
  const session = code ? sessions.get(code.toUpperCase()) : undefined;
  if (!session) throw new HostError("Игровая сессия не найдена");
  return session;
}

export function requireHost(code?: string | null, hostToken?: string | null): HostSession {
  const session = getHostSession(code);
  if (!hostToken || session.hostToken !== hostToken) throw new HostError("Нет прав ведущего");
  return session;
}

export function updateHostConfig(session: HostSession, config: Partial<GameConfig>): void {
  if (session.started) throw new HostError("Игра уже началась, параметры менять нельзя");
  const merged: GameConfig = { ...session.config, ...config };
  const error = validateHostConfig(merged);
  if (error) throw new HostError(error);
  session.config = merged;
  for (const player of session.players.values()) {
    player.game.config = { ...merged };
  }
}

export function startHostSession(session: HostSession): void {
  if (session.players.size === 0) throw new HostError("Пока нет ни одного игрока");
  for (const player of session.players.values()) {
    player.game.config = { ...session.config };
  }
  session.started = true;
}

export function finishHostSession(session: HostSession): void {
  if (!session.started) throw new HostError("Игра ещё не началась");
  session.summary = true;
}

function uniqueDisplayName(session: HostSession, rawName: string): string {
  const base = rawName.trim().slice(0, 24) || "Игрок";
  const same = [...session.players.values()].filter((p) => p.rawName === base).length;
  return same === 0 ? base : `${base} ${same + 1}`;
}

export function joinSession(session: HostSession, name: string): Player {
  const rawName = name.trim().slice(0, 24) || "Игрок";
  const publicId = randomToken("pl");
  const player: Player = {
    token: randomToken("t"),
    publicId,
    rawName,
    displayName: uniqueDisplayName(session, rawName),
    joinedAt: Date.now(),
    game: createSession(publicId, session.config),
  };
  session.players.set(player.token, player);
  return player;
}

export function requirePlayer(code?: string | null, token?: string | null) {
  const session = getHostSession(code);
  const player = token ? session.players.get(token) : undefined;
  if (!player) throw new HostError("Игрок не найден в этой сессии");
  return { session, player };
}

/** Плотный рейтинг: одинаковые очки делят место без пропусков (1, 2, 2, 3). */
export function playerRanking(session: HostSession, player: Player) {
  const scores = [...new Set([...session.players.values()].map((item) => item.game.score))].sort(
    (a, b) => b - a,
  );
  return {
    rank: Math.max(1, scores.indexOf(player.game.score) + 1),
    playerCount: session.players.size,
  };
}

function phaseOfGame(game: Session): Phase {
  if (game.cycle > game.config.gameLength) return "finished";
  return game.researchUsed < game.config.researchMoves ? "research" : "development";
}

export type CycleCell = { points: number; total: number };

export type PlayerSummary = {
  id: string;
  name: string;
  score: number;
  cycle: number;
  finished: boolean;
  completedCycles: number;
  /** По одной записи на завершённый цикл, индекс = номер цикла − 1. */
  cycles: (CycleCell | null)[];
};

export type FinalPlayerSummary = {
  id: string;
  rank: number;
  name: string;
  score: number;
  completedCycles: number;
  avgPerCompletedCycle: number | null;
};

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid] ?? null;
  const left = sorted[mid - 1];
  const right = sorted[mid];
  if (left === undefined || right === undefined) return null;
  return (left + right) / 2;
}

function worstQuartileMean(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const take = Math.max(1, Math.ceil(sorted.length * 0.25));
  const worst = sorted.slice(0, take);
  return worst.reduce((sum, value) => sum + value, 0) / worst.length;
}

/** Публичное состояние для экрана ведущего: без скрытых значений полей. */
export function hostView(session: HostSession) {
  const gameLength = session.config.gameLength;
  const players: PlayerSummary[] = [...session.players.values()]
    .sort((a, b) => a.joinedAt - b.joinedAt)
    .map((p) => {
      const finished = phaseOfGame(p.game) === "finished";
      const currentCycle = Math.min(p.game.cycle, gameLength);
      const cycles: (CycleCell | null)[] = new Array(gameLength).fill(null);
      let total = 0;
      for (let c = 1; c <= gameLength; c += 1) {
        const entries = p.game.history.filter((h) => h.cycle === c);
        const points = entries.reduce((sum, h) => sum + h.points, 0);
        total += points;
        const done = finished || p.game.cycle > c;
        if (done) cycles[c - 1] = { points, total };
      }
      const completedCycles = cycles.filter(Boolean).length;
      return {
        id: p.publicId,
        name: p.displayName,
        score: p.game.score,
        cycle: currentCycle,
        finished,
        completedCycles,
        cycles,
      };
    });
  const allFinished = players.length > 0 && players.every((p) => p.finished);
  const scoreValues = players.map((p) => p.score);
  const ranks = [...new Set(scoreValues)].sort((a, b) => b - a);
  const ranked = players
    .map<FinalPlayerSummary>((p) => ({
      id: p.id,
      rank: Math.max(1, ranks.indexOf(p.score) + 1),
      name: p.name,
      score: p.score,
      completedCycles: p.completedCycles,
      avgPerCompletedCycle: p.completedCycles > 0 ? p.score / p.completedCycles : null,
    }))
    .sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name, "ru"));
  const cutoffScore = ranked[9]?.score;
  const top = cutoffScore === undefined ? ranked : ranked.filter((p, i) => i < 10 || p.score === cutoffScore);
  const averageValues = ranked.flatMap((p) =>
    p.avgPerCompletedCycle === null ? [] : [p.avgPerCompletedCycle],
  );

  return {
    code: session.code,
    config: session.config,
    started: session.started,
    playerCount: players.length,
    players,
    summary: {
      visible: session.summary || (session.started && allFinished),
      allFinished,
      playerCount: players.length,
      scoreMedian: median(scoreValues),
      scoreWorstQuartileMean: worstQuartileMean(scoreValues),
      avgPerCompletedCycleMedian: median(averageValues),
      avgPerCompletedCycleWorstQuartileMean: worstQuartileMean(averageValues),
      top,
    },
  };
}
