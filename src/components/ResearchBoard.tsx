import { Fragment, useCallback, useEffect, useMemo, useState } from "react";

import {
  GRID_SIZE,
  boardStats,
  cellName,
  generateBoard,
  isCenter,
  validateBoard,
  type Board,
} from "@/lib/board";
import { createRng, randomSeed } from "@/lib/prng";

function valueLabel(v: number) {
  if (v === 0) return "0";
  return v > 0 ? `+${v}` : `−${Math.abs(v)}`;
}

function tileClasses(value: number, open: boolean, center: boolean) {
  if (center) return "bg-[var(--tile-center)] text-[var(--tile-ink-strong)]";
  if (!open) return "bg-[var(--tile-closed)] text-transparent";
  if (value > 0) return "bg-[var(--tile-positive)] text-[var(--tile-ink-strong)]";
  return "bg-[var(--tile-negative)] text-[var(--tile-ink-strong)]";
}

export function ResearchBoard() {
  const [board, setBoard] = useState<Board | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<number[]>([]);
  const [revealAll, setRevealAll] = useState(false);
  const [savedOpen, setSavedOpen] = useState<number[]>([]);

  const restart = useCallback(() => {
    try {
      setBoard(generateBoard(createRng(randomSeed())));
      setError(null);
    } catch (e) {
      setBoard(null);
      setError(e instanceof Error ? e.message : String(e));
    }
    setOpen([]);
    setSavedOpen([]);
    setRevealAll(false);
  }, []);

  // Генерация после монтирования: случайность не должна попадать в SSR-разметку.
  useEffect(() => {
    restart();
  }, [restart]);

  const openSet = useMemo(() => new Set(open), [open]);

  const toggleTile = (index: number) => {
    if (isCenter(index) || revealAll) return;
    setOpen((prev) => (prev.includes(index) ? prev.filter((i) => i !== index) : [...prev, index]));
  };

  const toggleRevealAll = () => {
    if (revealAll) {
      setOpen(savedOpen);
      setRevealAll(false);
    } else {
      setSavedOpen(open);
      setRevealAll(true);
    }
  };

  const validation = useMemo(() => (board ? validateBoard(board) : null), [board]);
  const stats = useMemo(() => (board ? boardStats(board) : null), [board]);

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4">
      {board ? (
        <div
          className="grid gap-[2px] rounded-xl bg-[var(--board-frame)] p-[6px] sm:gap-1 sm:p-2"
          style={{ gridTemplateColumns: `repeat(${GRID_SIZE + 1}, minmax(0, 1fr))` }}
        >
          <div aria-hidden className="aspect-square" />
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
              <div className="flex aspect-square items-center justify-center text-[10px] font-semibold text-muted-foreground sm:text-sm">
                {String.fromCharCode(65 + r)}
              </div>
              {Array.from({ length: GRID_SIZE }, (_, c) => {
                const i = r * GRID_SIZE + c;
                const value = board[i]!;
                const center = isCenter(i);
                const shown = center || revealAll || openSet.has(i);
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => toggleTile(i)}
                    aria-label={`${cellName(i)}${shown ? `: ${valueLabel(value)}` : ""}`}
                    className={`flex aspect-square items-center justify-center rounded-[4px] text-[10px] font-semibold tabular-nums transition-colors duration-200 sm:rounded-md sm:text-sm ${tileClasses(
                      value,
                      shown,
                      center,
                    )}`}
                  >
                    {valueLabel(value)}
                  </button>
                );
              })}
            </Fragment>
          ))}
        </div>
      ) : (
        <div className="aspect-square w-full rounded-xl border border-input bg-card" />
      )}

      <div className="flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          onClick={restart}
          className="inline-flex h-12 flex-1 items-center justify-center rounded-lg bg-primary text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
        >
          Начать заново
        </button>
        <button
          type="button"
          onClick={toggleRevealAll}
          className="inline-flex h-12 flex-1 items-center justify-center rounded-lg border border-input bg-card text-sm font-semibold text-foreground transition-colors hover:bg-accent"
        >
          {revealAll ? "Скрыть всё" : "Открыть всё"}
        </button>
      </div>

      {error ? (
        <p className="rounded-lg border border-destructive bg-card p-3 text-sm font-semibold text-destructive">
          {error}
        </p>
      ) : null}

      {board && validation && stats ? (
        <section className="space-y-3 rounded-lg border border-input bg-card p-3 text-xs tabular-nums text-muted-foreground">
          <p className="text-sm font-semibold text-foreground">Отладка</p>

          <p
            className={`text-sm font-semibold ${
              validation.valid ? "text-[var(--tile-positive-ink)]" : "text-destructive"
            }`}
          >
            {validation.valid ? "Поле валидно" : validation.errors.join("; ")}
          </p>

          <div>
            <p className="mb-1 font-medium text-foreground">Количество плиток по значениям</p>
            <div className="grid grid-cols-3 gap-x-3 gap-y-1 sm:grid-cols-4">
              {stats.counts.map(({ value, count }) => (
                <span key={value}>
                  {valueLabel(value)}: {count}
                </span>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-1 font-medium text-foreground">
              Положительные клетки по числу положительных соседей
            </p>
            <p>
              1: {stats.degrees[1]} · 2: {stats.degrees[2]} · 3: {stats.degrees[3]} · 4:{" "}
              {stats.degrees[4]}
            </p>
            <p>
              Положительных: {stats.positives} · Отрицательных: {stats.negatives}
            </p>
          </div>
        </section>
      ) : null}
    </div>
  );
}

