import { describe, expect, it } from "vitest";

import { CENTER_INDEX } from "./board";
import { MoveError, createSession, release, research, toPublicState, type Session } from "./game-store";
import { cycleScores, deserializeSession, isFinished, serializeSession, sessionMetric } from "./local-game";

const SEED = 4242;
const NEAR = 39; // E4 — сосед центра E5
const NEAR2 = 41; // E6
const FAR = 0; // A1

const start = (config = { researchMoves: 3, developmentMoves: 1, gameLength: 15 }) =>
  createSession("test", config, SEED);

/** Исследует любую доступную клетку. */
function researchAny(session: Session) {
  for (let index = 0; index < 81; index += 1) {
    try {
      research(session, index);
      return;
    } catch {
      /* клетка недоступна — пробуем следующую */
    }
  }
  throw new Error("нет доступной клетки для исследования");
}

describe("партия: зерно и старт", () => {
  it("RS-BOARD-009: партии с одним зерном получают одно поле и одни интервалы, зерно хранится в партии", () => {
    const a = start();
    const b = start();
    expect(a.seed).toBe(SEED);
    expect(a.board).toEqual(b.board);
    expect([...a.intervals]).toEqual([...b.intervals]);
    const other = createSession("test", undefined, SEED + 1);
    expect(other.board).not.toEqual(a.board);
  });

  it("RS-BOARD-010: без явного зерна у каждой партии своё поле", () => {
    expect(createSession("a").board).not.toEqual(createSession("b").board);
  });

  it("RS-SCORE-003: центр E5 с начала разработан, стоит 0 и не разрабатывается повторно", () => {
    const s = start({ researchMoves: 0, developmentMoves: 1, gameLength: 15 });
    const state = toPublicState(s);
    expect(state.cells).toEqual([{ index: CENTER_INDEX, kind: "developed", value: 0, removed: false }]);
    expect(state.score).toBe(0);
    expect(() => release(s, CENTER_INDEX, s.moveSeq)).toThrow(MoveError);
  });
});

describe("партия: исследование", () => {
  it("RS-MOVE-003: первое исследование соседней клетки открывает широкий интервал", () => {
    const s = start();
    research(s, NEAR);
    const cell = toPublicState(s).cells.find((c) => c.index === NEAR);
    expect(cell).toMatchObject({ kind: "researched", depth: 1 });
    expect(cell && cell.kind === "researched" ? cell.interval : null).toEqual(s.intervals.get(NEAR)!.wide);
    expect(toPublicState(s).researchLeft).toBe(2);
  });

  it("RS-MOVE-004: повторное исследование сужает интервал, третье отклоняется", () => {
    const s = start();
    research(s, NEAR);
    research(s, NEAR);
    const cell = toPublicState(s).cells.find((c) => c.index === NEAR);
    expect(cell).toMatchObject({ kind: "researched", depth: 2, interval: s.intervals.get(NEAR)!.narrow });
    expect(() => research(s, NEAR)).toThrow("Клетка уже исследована углублённо");
  });

  it("RS-MOVE-005: нельзя исследовать центр, далёкую и разработанную клетку", () => {
    const s = start({ researchMoves: 1, developmentMoves: 1, gameLength: 15 });
    expect(() => research(s, CENTER_INDEX)).toThrow(MoveError);
    expect(() => research(s, FAR)).toThrow(MoveError);
    expect(() => research(s, 99)).toThrow("Неверная клетка");
    research(s, NEAR);
    release(s, NEAR, s.moveSeq);
    expect(() => research(s, NEAR)).toThrow("Клетка уже разработана");
    expect(toPublicState(s).cycle).toBe(2);
  });
});

describe("партия: цикл и разработка", () => {
  it("RS-MOVE-001: цикл — исследования, затем разработки, затем следующий цикл", () => {
    const s = start();
    expect(toPublicState(s)).toMatchObject({ cycle: 1, phase: "research", researchLeft: 3, developmentLeft: 1 });
    researchAny(s);
    researchAny(s);
    expect(toPublicState(s).phase).toBe("research");
    researchAny(s);
    expect(toPublicState(s).phase).toBe("development");
    release(s, NEAR, s.moveSeq);
    expect(toPublicState(s)).toMatchObject({ cycle: 2, phase: "research", researchLeft: 3 });
  });

  it("RS-MOVE-012: в фазе исследования релиз отклоняется, в фазе разработки — исследование", () => {
    const s = start({ researchMoves: 1, developmentMoves: 1, gameLength: 15 });
    expect(() => release(s, NEAR, s.moveSeq)).toThrow("Сейчас идёт этап исследований");
    research(s, NEAR);
    expect(() => research(s, NEAR2)).toThrow("Сейчас идёт этап разработки");
  });

  it("RS-MOVE-007, RS-SCORE-001, RS-SCORE-004: разработка открывает значение, меняет очки и пишет историю", () => {
    const s = start({ researchMoves: 1, developmentMoves: 1, gameLength: 15 });
    research(s, NEAR);
    release(s, NEAR, s.moveSeq);
    const value = s.board[NEAR]!;
    const state = toPublicState(s);
    expect(state.score).toBe(value);
    expect(state.cells.find((c) => c.index === NEAR)).toEqual({
      index: NEAR, kind: "developed", value, removed: false,
    });
    expect(state.history).toEqual([
      { cycle: 1, index: NEAR, cell: "E4", action: "develop", points: value, total: value },
    ]);
  });

  it("RS-MOVE-008, RS-MOVE-009: разработка должна примыкать к разработанной клетке; исследовать её не обязательно", () => {
    const s = start({ researchMoves: 0, developmentMoves: 2, gameLength: 15 });
    expect(() => release(s, FAR, s.moveSeq)).toThrow("Разработка должна примыкать к уже разработанной клетке");
    release(s, NEAR, s.moveSeq); // не исследована
    release(s, NEAR - 1, s.moveSeq); // E3 примыкает к E4
    expect(toPublicState(s).score).toBe(s.board[NEAR]! + s.board[NEAR - 1]!);
  });

  it("RS-MOVE-010, RS-MOVE-011, RS-SCORE-002: удаление вычитает значение, повторная разработка возвращает", () => {
    const s = start({ researchMoves: 0, developmentMoves: 1, gameLength: 15 });
    const value = s.board[NEAR]!;
    release(s, NEAR, s.moveSeq);
    release(s, NEAR, s.moveSeq);
    expect(toPublicState(s).score).toBe(0);
    expect(toPublicState(s).cells.find((c) => c.index === NEAR)).toMatchObject({ removed: true, value });
    release(s, NEAR, s.moveSeq);
    expect(toPublicState(s).score).toBe(value);
    expect(s.history.map((h) => [h.action, h.points])).toEqual([
      ["develop", value], ["remove", -value], ["redevelop", value],
    ]);
    // удалённая клетка остаётся опорой для соседней разработки
    release(s, NEAR, s.moveSeq);
    release(s, NEAR - 1, s.moveSeq);
    expect(toPublicState(s).score).toBe(s.board[NEAR - 1]!);
  });

  it("RS-MOVE-015: повторный релиз с тем же номером хода не учитывается", () => {
    const s = start({ researchMoves: 0, developmentMoves: 2, gameLength: 15 });
    const seq = s.moveSeq;
    release(s, NEAR, seq);
    const score = s.score;
    expect(() => release(s, NEAR2, seq)).toThrow("Этот ход уже учтён");
    expect(s.score).toBe(score);
    expect(s.history).toHaveLength(1);
  });

  it("RS-MOVE-014: при 0 исследований цикл состоит только из разработки, при 0 разработок — только из исследований", () => {
    const dev = start({ researchMoves: 0, developmentMoves: 1, gameLength: 15 });
    expect(toPublicState(dev).phase).toBe("development");
    release(dev, NEAR, dev.moveSeq);
    expect(toPublicState(dev)).toMatchObject({ cycle: 2, phase: "development" });

    const res = start({ researchMoves: 1, developmentMoves: 0, gameLength: 15 });
    researchAny(res);
    expect(toPublicState(res)).toMatchObject({ cycle: 2, phase: "research", score: 0 });
  });

  it("RS-MOVE-013: после последнего цикла партия окончена, ходы отклоняются, поле раскрыто", () => {
    const s = start({ researchMoves: 0, developmentMoves: 1, gameLength: 15 });
    expect(toPublicState(s).revealed).toBeNull();
    for (let i = 0; i < 15; i += 1) release(s, NEAR, s.moveSeq);
    expect(isFinished(s)).toBe(true);
    const state = toPublicState(s);
    expect(state.phase).toBe("finished");
    expect(state.cycle).toBe(15);
    expect(state.revealed).toEqual(s.board);
    expect(() => release(s, NEAR, s.moveSeq)).toThrow("Игра завершена");
    expect(() => research(s, NEAR2)).toThrow("Игра завершена");
  });
});

describe("партия: очки по циклам, показатели, сохранение", () => {
  it("RS-SCORE-010: очки считаются по завершённым циклам", () => {
    const s = start({ researchMoves: 0, developmentMoves: 2, gameLength: 15 });
    expect(cycleScores(s)).toEqual([]);
    release(s, NEAR, s.moveSeq);
    expect(cycleScores(s)).toEqual([]); // цикл 1 ещё идёт
    release(s, NEAR2, s.moveSeq);
    expect(cycleScores(s)).toEqual([s.board[NEAR]! + s.board[NEAR2]!]);
    release(s, NEAR, s.moveSeq);
    release(s, NEAR, s.moveSeq);
    expect(cycleScores(s)).toEqual([s.board[NEAR]! + s.board[NEAR2]!, 0]);
    expect(cycleScores(s).reduce((a, b) => a + b, 0)).toBe(s.score);
  });

  it("RS-SCORE-013: снимок цикла — прибыль, исследованные клетки, средний спрос, затраты на исследования", () => {
    const s = start({ researchMoves: 2, developmentMoves: 1, gameLength: 15 });
    expect(sessionMetric(s)).toEqual({ cycle: 1, profit: 0, researched: 1, demand: 0, researchCost: 0 });
    research(s, NEAR);
    research(s, NEAR2);
    release(s, NEAR, s.moveSeq);
    const value = s.board[NEAR]!;
    expect(sessionMetric(s)).toEqual({ cycle: 1, profit: value, researched: 3, demand: value, researchCost: 2 });
    expect(sessionMetric(s)).not.toHaveProperty("board");
  });

  it("RS-SOLO-005, RS-MOVE-017: сохранённая партия восстанавливается с тем же полем, циклом, фазой, очками и историей", () => {
    const s = start();
    research(s, NEAR);
    research(s, NEAR);
    research(s, NEAR2);
    release(s, NEAR, s.moveSeq);
    research(s, NEAR2);
    const restored = deserializeSession(serializeSession(s));
    expect(restored).not.toBeNull();
    expect(restored!.seed).toBe(SEED);
    expect(restored!.board).toEqual(s.board);
    expect(toPublicState(restored!)).toEqual(toPublicState(s));
    expect([...restored!.intervals]).toEqual([...s.intervals]);
    // восстановленная партия продолжается с того же места
    research(restored!, 31);
    expect(toPublicState(restored!).researchLeft).toBe(1);
  });

  it("RS-SOLO-005: пустое или повреждённое сохранение не восстанавливается; партия до v2.4 остаётся без зерна", () => {
    expect(deserializeSession(null)).toBeNull();
    expect(deserializeSession("{oops")).toBeNull();
    expect(deserializeSession(JSON.stringify({ board: [1, 2] }))).toBeNull();
    const legacy = JSON.parse(serializeSession(start())) as Record<string, unknown>;
    delete legacy["seed"];
    expect(deserializeSession(JSON.stringify(legacy))!.seed).toBeNull();
  });
});
