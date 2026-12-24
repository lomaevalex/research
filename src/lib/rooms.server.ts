import type { CycleMetric } from "./analytics";
import { validateConfig } from "./game";

export type Phase = "lobby" | "playing" | "finished";

export interface RoomConfig {
  researchMoves: number;
  developmentMoves: number;
  gameLength: number;
}

export interface RoomPlayer {
  id: string;
  token: string;
  name: string;
  cycleScores: number[];
  metrics: CycleMetric[];
  total: number;
  finished: boolean;
  joinedAt: number;
}

export interface Room {
  code: string;
  hostToken: string;
  config: RoomConfig;
  phase: Phase;
  version: number;
  players: RoomPlayer[];
  createdAt: number;
  lastActiveAt: number;
  finishedAt: number | null;
}

export const IDLE_TTL_MS = 12 * 60 * 60 * 1000;
export const FINISHED_TTL_MS = 2 * 60 * 60 * 1000;

declare global {
  // eslint-disable-next-line no-var
  var __devRooms: Map<string, Room> | undefined;
}

export const rooms: Map<string, Room> = (globalThis.__devRooms ??= new Map<string, Room>());

export class RoomError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

function randomToken(bytes = 24): string {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, "0")).join("");
}

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function randomCode(): string {
  const arr = new Uint8Array(5);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
}

const clampInt = (v: unknown, min: number, max: number, def: number) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return def;
  return Math.min(max, Math.max(min, Math.round(n)));
};

export function normalizeConfig(input: Partial<RoomConfig> = {}): RoomConfig {
  return {
    researchMoves: clampInt(input.researchMoves, 0, 9, 3),
    developmentMoves: clampInt(input.developmentMoves, 0, 9, 1),
    gameLength: clampInt(input.gameLength, 15, 40, 20),
  };
}

function touch(room: Room, now = Date.now()) {
  room.lastActiveAt = now;
}

export function cleanupRooms(now = Date.now()): number {
  let removed = 0;
  for (const [code, room] of rooms) {
    const idle = now - room.lastActiveAt;
    const expired =
      idle > IDLE_TTL_MS || (room.phase === "finished" && idle > FINISHED_TTL_MS);
    if (expired) {
      rooms.delete(code);
      removed++;
    }
  }
  return removed;
}

export function createRoom(config?: Partial<RoomConfig>, now = Date.now()): Room {
  cleanupRooms(now);
  let code = randomCode();
  while (rooms.has(code)) code = randomCode();
  const room: Room = {
    code,
    hostToken: randomToken(),
    config: normalizeConfig(config),
    phase: "lobby",
    version: 1,
    players: [],
    createdAt: now,
    lastActiveAt: now,
    finishedAt: null,
  };
  rooms.set(code, room); // never clear existing rooms
  return room;
}

export function getRoom(code: string, now = Date.now()): Room {
  const room = rooms.get(String(code || "").toUpperCase());
  if (!room) throw new RoomError(404, "Комната не найдена");
  touch(room, now);
  return room;
}

export function requireHost(room: Room, hostToken: unknown) {
  if (typeof hostToken !== "string" || hostToken !== room.hostToken) {
    throw new RoomError(403, "Неверный токен ведущего");
  }
}

export function findPlayer(room: Room, token: unknown): RoomPlayer {
  const p = room.players.find((x) => x.token === token);
  if (!p) throw new RoomError(404, "Игрок не найден");
  return p;
}

function normalizeName(raw: string): string {
  return raw.trim().slice(0, 40) || "Игрок";
}

/** Ключ сравнения имён: без учёта регистра и пробелов по краям. */
function nameKey(name: string): string {
  return name.trim().toLowerCase();
}

/**
 * Вход в комнату. Игрок определяется только по token (ADR-0008):
 * - token из этой комнаты восстанавливает сессию, имя не важно;
 * - после завершения игры вход без своего token отклоняется: `finished` (RS-JOIN-018);
 * - занятое имя без своего token отклоняется: `name_taken` в лобби, `started` во время игры;
 * - новый участник с уникальным именем принимается в лобби и во время игры (ADR-0009).
 */
export function joinRoom(
  room: Room,
  name: string,
  token?: unknown,
  now = Date.now(),
): { player: RoomPlayer; reconnected: boolean } {
  if (typeof token === "string" && token) {
    const own = room.players.find((player) => player.token === token);
    if (own) return { player: own, reconnected: true };
  }
  if (room.phase === "finished") throw new RoomError(409, "finished");
  const normalized = normalizeName(String(name ?? ""));
  const key = nameKey(normalized);
  if (room.players.some((player) => nameKey(player.name) === key)) {
    throw new RoomError(409, room.phase === "lobby" ? "name_taken" : "started");
  }
  const player: RoomPlayer = {
    id: randomToken(8),
    token: randomToken(),
    name: normalized,
    cycleScores: [],
    metrics: [],
    total: 0,
    finished: false,
    joinedAt: now,
  };
  room.players.push(player);
  room.version++;
  return { player, reconnected: false };
}

export function startRoom(room: Room, config?: Partial<RoomConfig>) {
  if (room.phase !== "lobby") throw new RoomError(409, "Игра уже начата");
  const next = config ? normalizeConfig({ ...room.config, ...config }) : room.config;
  const invalid = validateConfig(next);
  if (invalid) throw new RoomError(400, invalid);
  room.config = next;
  room.phase = "playing";
  room.version++;
}

export function finishRoom(room: Room, now = Date.now()) {
  if (room.phase !== "finished") {
    room.phase = "finished";
    room.finishedAt = now;
    room.version++;
  }
}

/** Место: равные итоги делят место, следующее идёт без пропуска (1, 2, 2, 3). */
export function rankOf(room: Room, player: RoomPlayer): number {
  const higher = new Set<number>();
  for (const p of room.players) if (p.total > player.total) higher.add(p.total);
  return higher.size + 1;
}

export interface ReportInput {
  cycleScores?: unknown;
  finished?: unknown;
  metric?: unknown;
}

function normalizeMetric(input: unknown, gameLength: number): CycleMetric | null {
  if (!input || typeof input !== "object") return null;
  const value = input as Record<string, unknown>;
  const cycle = Number(value["cycle"]);
  const profit = Number(value["profit"]);
  const researched = Number(value["researched"]);
  const demand = Number(value["demand"]);
  const researchCost = Number(value["researchCost"]);
  if (!Number.isInteger(cycle) || cycle < 1 || cycle > gameLength) return null;
  if (![profit, researched, demand, researchCost].every(Number.isFinite)) return null;
  return {
    cycle,
    profit: Math.round(profit),
    researched: Math.max(0, Math.min(81, Math.round(researched))),
    demand: Math.round(demand * 100) / 100,
    researchCost: Math.max(0, Math.round(researchCost)),
  };
}

export function reportProgress(room: Room, player: RoomPlayer, input: ReportInput) {
  if (room.phase !== "playing") throw new RoomError(409, "Игра не идёт");
  if (Array.isArray(input.cycleScores)) {
    const scores = input.cycleScores
      .slice(0, room.config.gameLength)
      .map((v) => (Number.isFinite(Number(v)) ? Math.round(Number(v)) : 0));
    player.cycleScores = scores;
    player.total = scores.reduce((a, b) => a + b, 0);
  }
  const metric = normalizeMetric(input.metric, room.config.gameLength);
  if (metric) {
    player.metrics ??= [];
    const index = player.metrics.findIndex((item) => item.cycle === metric.cycle);
    if (index >= 0) player.metrics[index] = metric;
    else player.metrics.push(metric);
  }
  if (input.finished === true || player.cycleScores.length >= room.config.gameLength) {
    player.finished = true;
  }
  room.version++;
}

export function playerStatus(room: Room, player?: RoomPlayer) {
  return {
    phase: room.phase,
    version: room.version,
    config: room.config,
    known: room.players.length,
    total: player?.total ?? null,
    rank: player ? rankOf(room, player) : null,
    cycles: player?.cycleScores.length ?? null,
    metrics: player?.metrics ?? [],
  };
}

export function fullView(room: Room) {
  return {
    room: room.code,
    phase: room.phase,
    version: room.version,
    config: room.config,
    players: room.players.map((p) => ({
      id: p.id,
      name: p.name,
      cycleScores: p.cycleScores,
      metrics: p.metrics ?? [],
      total: p.total,
      finished: p.finished,
      rank: rankOf(room, p),
    })),
  };
}

export function deleteRoom(code: string) {
  rooms.delete(code);
}
