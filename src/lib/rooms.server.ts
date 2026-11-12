import type { CycleMetric } from "./analytics";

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
  colorIndex: number | null;
  joinedAt: number;
}

export interface Room {
  code: string;
  hostToken: string;
  config: RoomConfig;
  phase: Phase;
  version: number;
  players: RoomPlayer[];
  nextColor: number;
  createdAt: number;
  lastActiveAt: number;
  finishedAt: number | null;
}

export const IDLE_TTL_MS = 12 * 60 * 60 * 1000;
export const FINISHED_TTL_MS = 2 * 60 * 60 * 1000;
export const COLOR_COUNT = 10;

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
    nextColor: 0,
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

function uniqueName(room: Room, raw: string): string {
  const base = normalizeName(raw);
  const names = new Set(room.players.map((p) => p.name));
  if (!names.has(base)) return base;
  let i = 2;
  while (names.has(`${base} (${i})`)) i++;
  return `${base} (${i})`;
}

export function joinRoom(
  room: Room,
  name: string,
  now = Date.now(),
): { player: RoomPlayer; reconnected: boolean } {
  const normalized = normalizeName(String(name ?? ""));
  const existing = room.players.find((player) => player.name === normalized);
  if (existing) return { player: existing, reconnected: true };
  if (room.phase === "finished") throw new RoomError(409, "Игра уже завершена");
  const player: RoomPlayer = {
    id: randomToken(8),
    token: randomToken(),
    name: uniqueName(room, normalized),
    cycleScores: [],
    metrics: [],
    total: 0,
    finished: false,
    colorIndex: null,
    joinedAt: now,
  };
  room.players.push(player);
  room.version++;
  return { player, reconnected: false };
}

export function startRoom(room: Room, config?: Partial<RoomConfig>) {
  if (room.phase !== "lobby") throw new RoomError(409, "Игра уже начата");
  if (config) room.config = normalizeConfig({ ...room.config, ...config });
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

/** Dense ranking: equal totals share a place (1, 1, 3). */
export function rankOf(room: Room, player: RoomPlayer): number {
  return room.players.filter((p) => p.total > player.total).length + 1;
}

export function topThree(room: Room): RoomPlayer[] {
  return room.players.filter((p) => p.total > 0 && rankOf(room, p) <= 3);
}

/** Assigns a session-stable color the first time a player reaches top-3. */
export function awardTopColor(room: Room, player: RoomPlayer): number | null {
  if (player.colorIndex !== null) return player.colorIndex;
  if (!topThree(room).includes(player)) return null;
  player.colorIndex = room.nextColor % COLOR_COUNT;
  room.nextColor++;
  return player.colorIndex;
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
  for (const p of room.players) awardTopColor(room, p);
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
      colorIndex: p.colorIndex,
      rank: rankOf(room, p),
    })),
  };
}

export function deleteRoom(code: string) {
  rooms.delete(code);
}
