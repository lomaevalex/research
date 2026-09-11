/**
 * Хранилище игровых сессий в памяти Node.js-процесса.
 * Сервер — единственный источник истины: настоящие значения поля живут только здесь.
 * Данные пропадают при перезапуске процесса — на этом этапе это допустимо.
 */

import { CENTER_INDEX, generateBoard, isCenter, type Board } from "./board";
import {
  DEFAULT_CONFIG,
  describeCell,
  isAdjacentToAny,
  planIntervals,
  type CellIntervals,
  type GameConfig,
  type HistoryAction,
  type HistoryEntry,
  type Interval,
  type Phase,
  type PublicCell,
  type PublicState,
} from "./game";

type Researched = { depth: 1 | 2; interval: Interval };

type Developed = { value: number; removed: boolean };

export type Session = {
  id: string;
  board: Board;
  config: GameConfig;
  cycle: number;
  researchUsed: number;
  developmentUsed: number;
  score: number;
  moveSeq: number;
  researched: Map<number, Researched>;
  developed: Map<number, Developed>;
  history: HistoryEntry[];
  /** Интервалы всех клеток, рассчитанные сразу после генерации поля. */
  intervals: Map<number, CellIntervals>;
};

const globalKey = "__research_game_sessions__";
const store: Map<string, Session> = ((globalThis as Record<string, unknown>)[globalKey] ??=
  new Map()) as Map<string, Session>;

export class MoveError extends Error {}

function newId() {
  return `p_${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
}

export function createSession(id: string, config?: GameConfig): Session {
  const board = generateBoard();
  return {
    id,
    board,
    config: { ...(config ?? DEFAULT_CONFIG) },
    cycle: 1,
    researchUsed: 0,
    developmentUsed: 0,
    score: 0,
    moveSeq: 0,
    researched: new Map(),
    // Стартовая клетка E5 сразу считается исследованной и разработанной:
    // от неё всегда можно начать исследования и релизы.
    developed: new Map([[CENTER_INDEX, { value: 0, removed: false }]]),
    history: [],
    intervals: planIntervals(board, CENTER_INDEX),
  };
}


export function getOrCreateSession(playerId?: string | null): Session {
  if (playerId) {
    const existing = store.get(playerId);
    if (existing) return existing;
  }
  const id = playerId && /^[\w-]{4,64}$/.test(playerId) ? playerId : newId();
  const session = createSession(id);
  store.set(id, session);
  return session;
}

function phaseOf(session: Session): Phase {
  if (session.cycle > session.config.gameLength) return "finished";
  if (session.researchUsed < session.config.researchMoves) return "research";
  if (session.developmentUsed < session.config.developmentMoves) return "development";
  return "research";
}

function advance(session: Session) {
  const { researchMoves, developmentMoves } = session.config;
  if (session.researchUsed >= researchMoves && session.developmentUsed >= developmentMoves) {
    session.cycle += 1;
    session.researchUsed = 0;
    session.developmentUsed = 0;
  }
}

export function research(session: Session, index: number): void {
  if (phaseOf(session) === "finished") throw new MoveError("Игра завершена");
  if (phaseOf(session) !== "research") throw new MoveError("Сейчас идёт этап разработки");
  if (!Number.isInteger(index) || index < 0 || index > 80) throw new MoveError("Неверная клетка");
  if (isCenter(index)) throw new MoveError("Центральная клетка уже известна");
  if (session.developed.has(index)) throw new MoveError("Клетка уже разработана");

  const known = session.researched.get(index);
  if (known?.depth === 2) throw new MoveError("Клетка уже исследована углублённо");

  if (!known) {
    const anchors = [...session.researched.keys(), ...session.developed.keys()];
    const effectiveAnchors = anchors.length > 0 ? anchors : [CENTER_INDEX];
    if (!isAdjacentToAny(index, effectiveAnchors)) {
      throw new MoveError("Исследовать можно только клетку рядом с исследованной или разработанной");
    }
  }

  const value = session.board[index]!;
  let interval: Interval;
  if (!known) {
    interval = randomInterval(value, 10);
    session.researched.set(index, { depth: 1, interval });
  } else {
    interval = randomInterval(value, 5, known.interval);
    session.researched.set(index, {
      depth: 2,
      interval,
    });
  }
  // Поддерживает уже живущие в памяти сессии после горячего обновления сервера.
  (session.issuedIntervals ??= []).push({ ...interval });

  session.researchUsed += 1;
  session.moveSeq += 1;
  advance(session);
}

/**
 * Разработческий ход. Тип действия определяет сервер по состоянию клетки:
 * нет записи → разработка, активная → удаление, удалённая → повторная разработка.
 */
export function release(session: Session, index: number, expectedMoveSeq: number): void {
  if (phaseOf(session) === "finished") throw new MoveError("Игра завершена");
  if (phaseOf(session) !== "development") throw new MoveError("Сейчас идёт этап исследований");
  if (expectedMoveSeq !== session.moveSeq) {
    // Повторная отправка того же «Релиза» — ход уже учтён, очки не начисляем.
    throw new MoveError("Этот ход уже учтён");
  }
  if (!Number.isInteger(index) || index < 0 || index > 80) throw new MoveError("Неверная клетка");
  if (isCenter(index)) throw new MoveError("Центральную клетку разрабатывать нельзя");

  const value = session.board[index]!;
  const existing = session.developed.get(index);
  let action: HistoryAction;
  let points: number;

  if (!existing) {
    // Новая разработка: связность считаем по всем когда-либо разработанным
    // клеткам, включая удалённые.
    if (session.developed.size === 0) {
      const needResearched = session.config.researchMoves > 0;
      if (needResearched && !session.researched.has(index)) {
        throw new MoveError("Первая разработка возможна только на исследованной клетке");
      }
      if (!needResearched && !isAdjacentToAny(index, [CENTER_INDEX])) {
        throw new MoveError("Первая разработка должна примыкать к центральной клетке");
      }
    } else if (!isAdjacentToAny(index, session.developed.keys())) {
      throw new MoveError("Разработка должна примыкать к уже разработанной клетке");
    }
    session.developed.set(index, { value, removed: false });
    session.researched.delete(index);
    action = "develop";
    points = value;
  } else if (!existing.removed) {
    // Удаление активной клетки: вычитаем её точное значение.
    existing.removed = true;
    action = "remove";
    points = -existing.value;
  } else {
    // Повторная разработка ранее удалённой клетки.
    existing.removed = false;
    action = "redevelop";
    points = existing.value;
  }

  session.score += points;
  session.history.push({
    cycle: session.cycle,
    index,
    cell: describeCell(index),
    action,
    points,
    total: session.score,
  });

  session.developmentUsed += 1;
  session.moveSeq += 1;
  advance(session);
}

export function resetSession(session: Session): Session {
  const fresh = createSession(session.id);
  store.set(session.id, fresh);
  return fresh;
}

/** Публичное состояние: скрытые значения клеток сюда не попадают. */
export function toPublicState(session: Session): PublicState {
  const cells: PublicCell[] = [];
  for (const [index, info] of session.researched) {
    cells.push({ index, kind: "researched", depth: info.depth, interval: info.interval });
  }
  for (const [index, info] of session.developed) {
    cells.push({ index, kind: "developed", value: info.value, removed: info.removed });
  }

  const phase = phaseOf(session);
  return {
    playerId: session.id,
    config: session.config,
    cycle: Math.min(session.cycle, session.config.gameLength),
    phase,
    researchLeft: Math.max(0, session.config.researchMoves - session.researchUsed),
    developmentLeft: Math.max(0, session.config.developmentMoves - session.developmentUsed),
    score: session.score,
    moveSeq: session.moveSeq,
    history: session.history,
    cells,
    centerIndex: 40,
    revealed: phase === "finished" ? [...session.board] : null,
  };
}

/** Отладка: полное поле по запросу игрока (кнопка «Открыть всё»). */
export function revealBoard(session: Session): number[] {
  return [...session.board];
}

export type IntervalStat = Interval & { count: number };

/** Частоты всех когда-либо выданных интервалов этой партии. */
export function intervalStats(session: Session): IntervalStat[] {
  const counts = new Map<string, IntervalStat>();
  for (const interval of session.issuedIntervals ?? []) {
    const key = `${interval.lo}:${interval.hi}`;
    const current = counts.get(key);
    if (current) current.count += 1;
    else counts.set(key, { ...interval, count: 1 });
  }
  return [...counts.values()].sort((a, b) => a.lo - b.lo || a.hi - b.hi);
}
