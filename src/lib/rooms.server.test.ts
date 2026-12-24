import { beforeEach, describe, expect, it } from "vitest";
import {
  FINISHED_TTL_MS,
  IDLE_TTL_MS,
  cleanupRooms,
  createRoom,
  finishRoom,
  fullView,
  joinRoom,
  playerStatus,
  rankOf,
  reportProgress,
  RoomError,
  rooms,
  startRoom,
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

const errorOf = (fn: () => unknown): RoomError => {
  try {
    fn();
  } catch (e) {
    if (e instanceof RoomError) return e;
    throw e;
  }
  throw new Error("ожидалась ошибка RoomError");
};

describe("вход и идентификация игрока", () => {
  it("RS-JOIN-004: новый игрок получает свой id и token, версия комнаты растёт", () => {
    const room = createRoom();
    const version = room.version;
    const a = joinRoom(room, "Аня");
    const b = joinRoom(room, "Вася");
    expect(a.reconnected).toBe(false);
    expect(a.player.token).not.toBe(b.player.token);
    expect(a.player.id).not.toBe(b.player.id);
    expect(room.players.map((p) => p.name)).toEqual(["Аня", "Вася"]);
    expect(room.version).toBe(version + 2);
  });

  it("RS-JOIN-006: занятое имя в лобби без своего token — 409 name_taken, чужой token не выдаётся", () => {
    const room = createRoom();
    const first = joinRoom(room, "Аня");
    const version = room.version;
    const error = errorOf(() => joinRoom(room, "  аня  "));
    expect(error.status).toBe(409);
    expect(error.message).toBe("name_taken");
    expect(room.players).toHaveLength(1);
    expect(room.players[0]?.token).toBe(first.player.token);
    expect(room.version).toBe(version);
  });

  it("RS-JOIN-007: имена сравниваются без учёта регистра и пробелов по краям, показываются как введены", () => {
    const room = createRoom();
    joinRoom(room, "Аня");
    for (const name of ["аня", "АНЯ", " Аня ", "аНЯ  "]) {
      expect(errorOf(() => joinRoom(room, name)).message).toBe("name_taken");
    }
    expect(joinRoom(room, "Анна").player.name).toBe("Анна");
    expect(room.players.map((p) => p.name)).toEqual(["Аня", "Анна"]);
  });

  it("RS-JOIN-008: во время игры имя зарегистрированного игрока без token — 409 started, его партия не меняется", () => {
    const room = createRoom({ gameLength: 15 });
    const { player } = joinRoom(room, "Аня");
    startRoom(room);
    reportProgress(room, player, { cycleScores: [7] });
    const playing = errorOf(() => joinRoom(room, "аня"));
    expect(playing.status).toBe(409);
    expect(playing.message).toBe("started");
    expect(room.players).toHaveLength(1);
    expect(player.total).toBe(7);
    expect(player.cycleScores).toEqual([7]);
  });

  it("RS-JOIN-009: опоздавший с новым уникальным именем принимается во время игры", () => {
    const room = createRoom();
    joinRoom(room, "Аня");
    startRoom(room);
    const late = joinRoom(room, "Вася");
    expect(late.reconnected).toBe(false);
    expect(room.players.map((p) => p.name)).toEqual(["Аня", "Вася"]);
  });

  it("RS-JOIN-010: после завершения новый игрок не принимается", () => {
    const room = createRoom();
    joinRoom(room, "Аня");
    startRoom(room);
    finishRoom(room);
    const error = errorOf(() => joinRoom(room, "Вася"));
    expect(error.status).toBe(409);
    expect(error.message).toBe("finished");
    expect(room.players).toHaveLength(1);
  });

  it("RS-JOIN-018: после завершения имя участника без token — 409 finished, а не started; token не выдаётся, итог не меняется", () => {
    const room = createRoom({ gameLength: 15 });
    const { player } = joinRoom(room, "Аня");
    startRoom(room);
    reportProgress(room, player, { cycleScores: [7] });
    finishRoom(room);
    const version = room.version;
    for (const name of ["Аня", " аня "]) {
      const error = errorOf(() => joinRoom(room, name));
      expect(error.status).toBe(409);
      expect(error.message).toBe("finished");
    }
    expect(errorOf(() => joinRoom(room, "Аня", "чужой-token")).message).toBe("finished");
    expect(room.players).toHaveLength(1);
    expect(room.version).toBe(version);
    expect(player.total).toBe(7);
  });

  it("RS-JOIN-011: join со своим token восстанавливает сессию в любой фазе, имя в запросе не важно", () => {
    const room = createRoom();
    const first = joinRoom(room, "Аня");
    const version = room.version;
    for (const phase of ["lobby", "playing", "finished"] as const) {
      if (phase === "playing") startRoom(room);
      if (phase === "finished") finishRoom(room);
      const again = joinRoom(room, "Вася", first.player.token);
      expect(again.reconnected).toBe(true);
      expect(again.player.id).toBe(first.player.id);
      expect(again.player.token).toBe(first.player.token);
      expect(again.player.name).toBe("Аня");
    }
    expect(room.players).toHaveLength(1);
    expect(room.version).toBe(version + 2); // только start и finish
  });

  it("RS-JOIN-011: чужой или неизвестный token не даёт доступа к игроку с тем же именем", () => {
    const room = createRoom();
    joinRoom(room, "Аня");
    expect(errorOf(() => joinRoom(room, "Аня", "не-тот-token")).message).toBe("name_taken");
    expect(errorOf(() => joinRoom(room, "Аня", 42)).message).toBe("name_taken");
  });
});

describe("старт игры", () => {
  it("RS-MOVE-014: сервер отклоняет старт с 0 исследований и 0 разработок, комната остаётся в лобби", () => {
    const room = createRoom();
    joinRoom(room, "Аня");
    const version = room.version;
    const error = errorOf(() => startRoom(room, { researchMoves: 0, developmentMoves: 0 }));
    expect(error.status).toBe(400);
    expect(error.message).toBe("Исследований и разработок в цикле не может быть 0 одновременно");
    expect(room.phase).toBe("lobby");
    expect(room.version).toBe(version);
    expect(room.config).toEqual({ researchMoves: 3, developmentMoves: 1, gameLength: 20 });
    startRoom(room, { researchMoves: 0, developmentMoves: 2, gameLength: 25 });
    expect(room.phase).toBe("playing");
    expect(room.config).toEqual({ researchMoves: 0, developmentMoves: 2, gameLength: 25 });
  });
});

describe("место игрока", () => {
  it("RS-SCORE-012: равные итоги делят место, следующее идёт без пропуска (1, 2, 2, 2, 3, 4)", () => {
    const room = createRoom({ gameLength: 15 });
    const totals = [12, 9, 9, 9, 7, 3];
    const players = totals.map((_, i) => joinRoom(room, `Игрок ${i + 1}`).player);
    startRoom(room);
    players.forEach((player, i) => reportProgress(room, player, { cycleScores: [totals[i]!] }));
    expect(players.map((player) => rankOf(room, player))).toEqual([1, 2, 2, 2, 3, 4]);
    expect(fullView(room).players.map((p) => p.rank)).toEqual([1, 2, 2, 2, 3, 4]);
    expect(playerStatus(room, players[4]).rank).toBe(3);
  });

  it("RS-SCORE-012: игроки без ходов учитываются с итогом 0", () => {
    const room = createRoom();
    const [a, b, c] = ["А", "Б", "В"].map((name) => joinRoom(room, name).player);
    startRoom(room);
    reportProgress(room, a!, { cycleScores: [5] });
    expect([a!, b!, c!].map((player) => rankOf(room, player))).toEqual([1, 2, 2]);
  });
});

describe("полное состояние комнаты", () => {
  it("RS-STATS-021: поля colorIndex в ответе ведущему нет", () => {
    const room = createRoom();
    const { player } = joinRoom(room, "Аня");
    startRoom(room);
    reportProgress(room, player, { cycleScores: [5] });
    expect(fullView(room).players[0]).not.toHaveProperty("colorIndex");
    expect(fullView(room).players[0]).not.toHaveProperty("token");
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
