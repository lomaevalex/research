import { beforeEach, describe, expect, it } from "vitest";
import {
  FINISHED_TTL_MS,
  IDLE_TTL_MS,
  awardTopColor,
  cleanupRooms,
  createRoom,
  finishRoom,
  joinRoom,
  reportProgress,
  rooms,
  startRoom,
  type RoomPlayer,
} from "./rooms.server";

beforeEach(() => {
  for (const k of [...rooms.keys()]) rooms.delete(k);
});

describe("rooms isolation", () => {
  it("creating a second room keeps the first", () => {
    const a = createRoom({ gameLength: 15 });
    const { player: p } = joinRoom(a, "Аня");
    const b = createRoom();
    expect(rooms.size).toBe(2);
    expect(rooms.get(a.code)?.players[0]?.token).toBe(p.token);
    expect(rooms.get(b.code)?.players).toHaveLength(0);
    expect(a.hostToken).not.toBe(b.hostToken);
    expect(a.config.gameLength).toBe(15);
  });
});

describe("join reconnect", () => {
  it("restores the same name without a duplicate or version bump", () => {
    const room = createRoom();
    const first = joinRoom(room, "Аня");
    const version = room.version;
    const second = joinRoom(room, "  Аня  ");

    expect(second.reconnected).toBe(true);
    expect(second.player.token).toBe(first.player.token);
    expect(second.player.id).toBe(first.player.id);
    expect(room.players).toHaveLength(1);
    expect(room.version).toBe(version);

    finishRoom(room);
    const afterFinish = joinRoom(room, "Аня");
    expect(afterFinish.reconnected).toBe(true);
    expect(afterFinish.player.token).toBe(first.player.token);
    expect(room.players).toHaveLength(1);
  });
});

describe("TTL cleanup", () => {
  it("removes idle >12h and finished >2h rooms", () => {
    const now = Date.now();
    const fresh = createRoom(undefined, now);
    const idle = createRoom(undefined, now - IDLE_TTL_MS - 1000);
    const done = createRoom(undefined, now - FINISHED_TTL_MS - 1000);
    finishRoom(done);
    const doneRecent = createRoom(undefined, now - 1000);
    finishRoom(doneRecent);
    cleanupRooms(now);
    expect(rooms.has(fresh.code)).toBe(true);
    expect(rooms.has(idle.code)).toBe(false);
    expect(rooms.has(done.code)).toBe(false);
    expect(rooms.has(doneRecent.code)).toBe(true);
  });
});

describe("cycle metrics", () => {
  it("stores only an aggregate snapshot and replaces it within the same cycle", () => {
    const room = createRoom({ gameLength: 15 });
    const { player } = joinRoom(room, "Аня");
    startRoom(room, { gameLength: 15 });
    reportProgress(room, player, {
      cycleScores: [],
      metric: { cycle: 1, profit: 0, researched: 4, demand: 0, researchCost: 2 },
    });
    reportProgress(room, player, {
      cycleScores: [7],
      metric: { cycle: 1, profit: 7, researched: 4, demand: 7, researchCost: 3 },
    });
    expect(player.metrics).toEqual([
      { cycle: 1, profit: 7, researched: 4, demand: 7, researchCost: 3 },
    ]);
    expect(player.metrics[0]).not.toHaveProperty("board");
  });
});

describe("awardTopColor", () => {
  it("assigns a color on entering top-3 and keeps it after dropping out", () => {
    const r = createRoom();
    const [a, b, c, d] = ["A", "B", "C", "D"].map((n) => joinRoom(r, n).player) as [
      RoomPlayer, RoomPlayer, RoomPlayer, RoomPlayer];
    const ps = [a, b, c, d] as const;
    startRoom(r);
    reportProgress(r, ps[0], { cycleScores: [5] });
    reportProgress(r, ps[1], { cycleScores: [4] });
    reportProgress(r, ps[2], { cycleScores: [3] });
    expect(ps.slice(0, 3).map((p) => p.colorIndex)).toEqual([0, 1, 2]);
    expect(ps[3].colorIndex).toBeNull();

    reportProgress(r, ps[3], { cycleScores: [10] });
    expect(ps[3].colorIndex).toBe(3);
    expect(ps[2].colorIndex).toBe(2); // dropped out of top-3, keeps color
    expect(awardTopColor(r, ps[2])).toBe(2);
  });
});
