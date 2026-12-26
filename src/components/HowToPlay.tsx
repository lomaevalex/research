import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

/**
 * Кнопка и модалка «Как играть»: закрывается крестиком, кликом по фону и Esc.
 * Окно рисуется в `document.body`: внутри закреплённой шапки игрока с размытием
 * слой `fixed` привязывался бы к шапке, а не к экрану (D-01, RS-UI-016).
 */
export function HowToPlay() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-9 items-center rounded-lg border border-input bg-card px-3 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
      >
        Как играть
      </button>
      {open
        ? createPortal(
            <div
              className="fixed inset-0 z-50 flex items-end justify-center bg-foreground/40 p-4 sm:items-center"
              onClick={() => setOpen(false)}
              role="dialog"
              aria-modal="true"
              aria-label="Как играть"
            >
              <div
                className="flex max-h-[calc(100dvh-2rem)] w-full max-w-md flex-col rounded-2xl border border-input bg-card p-5 shadow-lg"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex shrink-0 items-center justify-between gap-3">
                  <h2 className="text-lg font-bold text-foreground">Как играть</h2>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    aria-label="Закрыть"
                    className="-mr-2 -mt-2 h-8 w-8 shrink-0 rounded-full text-lg text-muted-foreground hover:bg-accent"
                  >
                    ×
                  </button>
                </div>
                <ul className="mt-3 min-h-0 list-disc space-y-2 overflow-y-auto pl-5 text-sm text-muted-foreground">
                  <li>Поле 9×9 — пространство гипотез. Центр E5 — стартовая точка.</li>
                  <li>
                    Исследование: нажмите на клетку рядом с известной — увидите широкий интервал
                    ценности. Повторное исследование сужает интервал.
                  </li>
                  <li>
                    Разработка: выберите клетку рядом с уже разработанной и нажмите «Релиз» —
                    получите её точное значение в очки.
                  </li>
                  <li>Разработанную клетку можно удалить: очки за неё вычтутся.</li>
                  <li>
                    Каждый цикл: несколько исследований, затем разработка. Цель — максимум очков.
                  </li>
                </ul>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
