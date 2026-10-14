import { useEffect, useState } from "react";

/** Кнопка и модалка «Как играть»: закрывается крестиком, кликом по фону и Esc. */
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
      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-foreground/40 p-4 sm:items-center"
          onClick={() => setOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Как играть"
        >
          <div
            className="relative w-full max-w-md rounded-2xl border border-input bg-card p-5 shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Закрыть"
              className="absolute right-3 top-3 h-8 w-8 rounded-full text-lg text-muted-foreground hover:bg-accent"
            >
              ×
            </button>
            <h2 className="text-lg font-bold text-foreground">Как играть</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-muted-foreground">
              <li>Поле 9×9 — пространство гипотез. Центр E5 — стартовая точка.</li>
              <li>
                Исследование: нажмите на клетку рядом с известной — увидите широкий интервал ценности.
                Повторное исследование сужает интервал.
              </li>
              <li>
                Разработка: выберите клетку рядом с уже разработанной и нажмите «Релиз» — получите её
                точное значение в очки.
              </li>
              <li>Разработанную клетку можно удалить: очки за неё вычтутся.</li>
              <li>Каждый цикл: несколько исследований, затем разработка. Цель — максимум очков.</li>
            </ul>
          </div>
        </div>
      ) : null}
    </>
  );
}
