import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";

import { GRID_SIZE, cellName, isCenter } from "@/lib/board";
import { ACTION_LABEL, formatInterval, type GameConfig, type PublicCell } from "@/lib/game";
import {
  MoveError,
  intervalStats,
  release,
  research,
  toPublicState,
  type Session,
} from "@/lib/game-store";
import { deserializeSession, newLocalSession, serializeSession } from "@/lib/local-game";

type CellView = Map<number, PublicCell>;

function intervalColor(lo: number, hi: number) {
  const mid = (lo + hi) / 2;
  const t = Math.min(1, Math.abs(mid) / 10);
  const lightness = 0.94 - 0.1 * t;
  const chroma = 0.04 + 0.1 * t;
  const hue = mid >= 0 ? 95 + 55 * t : 95 - 70 * t;
  return `oklch(${lightness.toFixed(3)} ${chroma.toFixed(3)} ${hue.toFixed(1)})`;
}

function valueLabel(v: number) {
  if (v === 0) return "0";
  return v > 0 ? `+${v}` : `−${Math.abs(v)}`;
}

/**
 * Игровое поле. Вся логика выполняется в браузере на чистых функциях.
 * persistKey — ключ localStorage для бесшовного восстановления (мультиплеер).
 * debug — кнопка «Открыть всё» (только одиночная тренировка).
 */
export function GameBoard({
  persistKey,
  config,
  locked = false,
  debug = false,
  onChange,
}: {
  persistKey?: string;
  config?: GameConfig;
  locked?: boolean;
  debug?: boolean;
  onChange?: (s: Session) => void;
}) {
  const [session, setSession] = useState<Session | null>(null);
  const [tick, setTick] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [debugOpen, setDebugOpen] = useState(false);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const busy = false;
  const ident = !debug;

  useEffect(() => {
    const restored = persistKey ? deserializeSession(localStorage.getItem(persistKey)) : null;
    const s = restored ?? newLocalSession(config);
    setSession(s);
    if (persistKey && !restored) localStorage.setItem(persistKey, serializeSession(s));
    onChangeRef.current?.(s);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [persistKey]);

  const state = useMemo(() => (session ? toPublicState(session) : null), [session, tick]);

  const commit = (s: Session) => {
    if (persistKey) localStorage.setItem(persistKey, serializeSession(s));
    setTick((t) => t + 1);
    onChangeRef.current?.(s);
  };

  const run = (fn: () => void) => {
    try {
      fn();
      setMessage(null);
      setSelected(null);
      commit(session!);
    } catch (e) {
      setMessage(e instanceof MoveError ? e.message : "Ход не выполнен");
    }
  };

  const cells: CellView = useMemo(() => {
    const map: CellView = new Map();
    for (const c of state?.cells ?? []) map.set(c.index, c);
    return map;
  }, [state]);

  const phase = state?.phase ?? "research";
  const finished = phase === "finished" || locked;

  const onCellClick = (index: number) => {
    if (!session || finished || isCenter(index)) return;
    if (phase === "development") {
      setSelected(index);
      setMessage(null);
      return;
    }
    run(() => research(session, index));
  };

  const onRelease = () => {
    if (!session || selected === null || phase !== "development" || locked) return;
    run(() => release(session, selected, session.moveSeq));
  };

  const onRestart = () => {
    const s = newLocalSession(config);
    setSession(s);
    setSelected(null);
    setMessage(null);
    setDebugOpen(false);
    commit(s);
  };

  const onToggleReveal = () => setDebugOpen((v) => !v);
  const debugBoard = debug && debugOpen && session ? session.board : null;
  const debugIntervals = debugBoard && session ? intervalStats(session) : [];

  const revealedBoard = debugBoard ?? state?.revealed ?? null;
  const developedSet = useMemo(() => {
    const set = new Set<number>();
    for (const c of state?.cells ?? []) if (c.kind === "developed" && !c.removed) set.add(c.index);
    return set;
  }, [state]);

  const cyclesLeft = state ? state.config.gameLength - state.cycle + 1 : Infinity;
  const cycleUrgent = !finished && cyclesLeft <= 5;
  const selectedCell = selected === null ? undefined : cells.get(selected);
  const selectionIsRemoval = selectedCell?.kind === "developed" && !selectedCell.removed;

  const frame =
    phase === "development"
      ? "border-sky-400 bg-sky-50/40"
      : finished
        ? "border-input bg-card"
        : "border-amber-300 bg-amber-50/40";

  return (
    <div className="flex w-full flex-col gap-4">
      <div
        className={`flex flex-col gap-4 rounded-2xl border-2 p-2 transition-colors sm:border-4 sm:p-3 ${frame}`}
      >
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-lg font-bold text-foreground">
              {finished ? "Игра завершена" : phase === "development" ? "Разработка" : "Исследование"}
            </p>
            <p className="text-xs text-muted-foreground">
              <span className={cycleUrgent ? "font-bold text-destructive" : ""}>
                Цикл {state?.cycle ?? 1} из {state?.config.gameLength ?? 20}
              </span>
              {!finished && phase === "research" ? ` · исследований осталось ${state?.researchLeft ?? 0}` : ""}
              {!finished && phase === "development" ? ` · разработок осталось ${state?.developmentLeft ?? 0}` : ""}
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs text-muted-foreground">Очки</p>
            <p className="text-2xl font-bold tabular-nums text-foreground">{state?.score ?? 0}</p>
          </div>
        </div>

        <div
          className="grid gap-[2px] rounded-xl bg-[var(--board-frame)] p-[2px] sm:gap-1 sm:p-2"
          style={{ gridTemplateColumns: `1.5rem repeat(${GRID_SIZE}, minmax(0, 1fr))` }}
        >
          <div aria-hidden />
          {Array.from({ length: GRID_SIZE }, (_, c) => (
            <div
              key={`col-${c}`}
              className="flex aspect-square items-center justify-center text-[10px] font-semibold tabular-nums text-muted-foreground sm:text-sm"
            >
              {c + 1}
            </div>
          ))}
          {Array.from({ length: GRID_SIZE }, (_, r) => (
            <Fragment key={`row-${r}`}>
              <div className="flex items-center justify-center text-[10px] font-semibold text-muted-foreground sm:text-sm">
                {String.fromCharCode(65 + r)}
              </div>
              {Array.from({ length: GRID_SIZE }, (_, c) => {
                const i = r * GRID_SIZE + c;
                const center = isCenter(i);
                const cell = cells.get(i);
                const isSelected = selected === i;

                let label = "";
                let className = "bg-[var(--tile-closed)] text-[var(--tile-ink-strong)]";
                // Точные значения — крупные, интервалы — мелкие, чтобы (−10:−1) помещался.
                let fontClass = "text-[13px] sm:text-base";
                let style: CSSProperties | undefined;

                if (center) {
                  label = "0";
                  className =
                    "bg-[var(--tile-center)] text-[var(--tile-ink-strong)] outline outline-2 -outline-offset-2 outline-sky-500";
                } else if (cell?.kind === "developed") {
                  label = valueLabel(cell.value);
                  className = cell.removed
                    ? "bg-[var(--tile-removed)] text-[var(--tile-removed-ink)]"
                    : cell.value > 0
                      ? "bg-[var(--tile-positive)] text-[var(--tile-ink-strong)]"
                      : "bg-[var(--tile-negative)] text-[var(--tile-ink-strong)]";
                } else if (revealedBoard) {
                  const v = revealedBoard[i] ?? 0;
                  label = valueLabel(v);
                  className =
                    v > 0
                      ? "bg-[var(--tile-positive)] text-[var(--tile-ink-strong)] opacity-70"
                      : "bg-[var(--tile-negative)] text-[var(--tile-ink-strong)] opacity-70";
                } else if (cell?.kind === "researched") {
                  label = formatInterval(cell.interval);
                  className = "text-[var(--tile-ink-strong)]";
                  fontClass = "text-[8px] sm:text-[10px]";
                  style = { backgroundColor: intervalColor(cell.interval.lo, cell.interval.hi) };
                }


                if (developedSet.has(i)) {
                  const parts: string[] = [];
                  if (r === 0 || !developedSet.has(i - GRID_SIZE)) parts.push("inset 0 3px 0 0 var(--dev-outline)");
                  if (r === GRID_SIZE - 1 || !developedSet.has(i + GRID_SIZE))
                    parts.push("inset 0 -3px 0 0 var(--dev-outline)");
                  if (c === 0 || !developedSet.has(i - 1)) parts.push("inset 3px 0 0 0 var(--dev-outline)");
                  if (c === GRID_SIZE - 1 || !developedSet.has(i + 1))
                    parts.push("inset -3px 0 0 0 var(--dev-outline)");
                  style = { ...style, boxShadow: parts.join(", ") };
                }

                return (
                  <button
                    key={i}
                    type="button"
                    disabled={busy || finished || center}
                    onClick={() => onCellClick(i)}
                    aria-label={`${cellName(i)}${label ? `: ${label}` : ""}`}
                    style={style}
                    className={`flex aspect-square items-center justify-center rounded-[4px] font-semibold leading-none tabular-nums transition-colors duration-200 sm:rounded-md ${fontClass} ${className} ${
                      isSelected
                        ? selectionIsRemoval
                          ? "outline outline-[3px] -outline-offset-2 outline-black"
                          : "outline outline-[3px] -outline-offset-2 outline-sky-500"
                        : cell?.kind === "researched" && cell.depth === 2
                          ? "outline outline-1 outline-foreground/25"
                          : ""
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </Fragment>
          ))}
        </div>

        <div className="sticky bottom-0 z-10 -mx-2 bg-background/90 px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur sm:static sm:mx-0 sm:bg-transparent sm:p-0">
        <button
          type="button"
          onClick={onRelease}
          disabled={phase !== "development" || selected === null || busy}
          className={`h-16 w-full rounded-xl text-lg font-bold text-white transition-all active:scale-[0.98] disabled:cursor-not-allowed disabled:text-muted-foreground enabled:shadow-lg ${
            selectionIsRemoval
              ? "enabled:bg-neutral-900 enabled:hover:bg-neutral-800"
              : "enabled:bg-sky-500 enabled:hover:bg-sky-600"
          } ${
            phase === "development"
              ? "disabled:bg-sky-100 disabled:opacity-100"
              : "border border-dashed border-border disabled:bg-muted/40"
          }`}
        >
          {phase === "development" ? (selectionIsRemoval ? "Удалить" : "Релиз") : ""}
        </button>
        </div>
      </div>

      {message ? (
        <p className="rounded-lg border border-destructive bg-card p-3 text-sm font-semibold text-destructive">
          {message}
        </p>
      ) : null}

      {finished ? (
        <div className="rounded-xl border border-input bg-card p-4">
          <p className="text-base font-bold text-foreground">
            Игра окончена. Итоговый счёт: {state?.score ?? 0}
          </p>
          {!ident ? (
            <button
              type="button"
              onClick={onRestart}
              className="mt-3 inline-flex h-11 items-center justify-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground"
            >
              Новая игра
            </button>
          ) : null}
        </div>
      ) : null}

      {!ident ? (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onToggleReveal}
            disabled={busy}
            className="inline-flex h-10 items-center justify-center rounded-lg border border-input bg-card px-3 text-xs font-semibold text-muted-foreground"
          >
            {debugBoard ? "Скрыть поле (отладка)" : "Открыть всё (отладка)"}
          </button>
          {!finished ? (
            <button
              type="button"
              onClick={onRestart}
              disabled={busy}
              className="inline-flex h-10 items-center justify-center rounded-lg border border-input bg-card px-3 text-xs font-semibold text-muted-foreground"
            >
              Новая игра
            </button>
          ) : null}
        </div>
      ) : null}

      {debugBoard ? (
        <section className="rounded-xl border border-input bg-card p-3">
          <p className="text-sm font-semibold text-foreground">Распределение интервалов на поле</p>
          {debugIntervals.length > 0 ? (
            <div className="mt-2 flex flex-col gap-1 text-xs tabular-nums">
              {debugIntervals.map((item) => (
                <p key={`${item.lo}:${item.hi}`}>
                  {formatInterval(item)} — <span className="font-semibold">{item.count}</span>
                </p>
              ))}
            </div>
          ) : (
            <p className="mt-1 text-xs text-muted-foreground">Интервалы недоступны.</p>
          )}

        </section>
      ) : null}

      <section className="rounded-xl border border-input bg-card p-3">
        <p className="mb-2 text-sm font-semibold text-foreground">История</p>
        {state && state.history.length > 0 ? (
          <table className="w-full text-left text-xs tabular-nums">
            <thead className="text-muted-foreground">
              <tr>
                <th className="py-1 font-medium">Цикл</th>
                <th className="py-1 font-medium">Клетка</th>
                <th className="py-1 font-medium">Действие</th>
                <th className="py-1 font-medium">Очки</th>
                <th className="py-1 font-medium">Всего</th>
              </tr>
            </thead>
            <tbody>
              {state.history.map((h, idx) => (
                <tr key={`${h.cycle}-${h.index}-${idx}`} className="border-t border-border">
                  <td className="py-1">{h.cycle}</td>
                  <td className="py-1">{h.cell}</td>
                  <td className="py-1">{ACTION_LABEL[h.action]}</td>
                  <td className={`py-1 ${h.points >= 0 ? "text-[var(--tile-positive-ink)]" : "text-destructive"}`}>
                    {valueLabel(h.points)}
                  </td>
                  <td className="py-1 font-semibold">{h.total}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="text-xs text-muted-foreground">Пока ни одна гипотеза не зарелизена.</p>
        )}
      </section>
    </div>
  );
}
