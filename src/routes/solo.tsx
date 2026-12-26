import { Link, createFileRoute } from "@tanstack/react-router";
import { useState } from "react";

import { GameBoard } from "@/components/GameBoard";
import { HowToPlay } from "@/components/HowToPlay";
import { ThemeSwitcher } from "@/components/ThemeSwitcher";

export const Route = createFileRoute("/solo")({
  head: () => ({
    meta: [
      { title: "Одиночная тренировка — Hypothesis Research" },
      {
        name: "description",
        content:
          "Одиночный режим Hypothesis Research: исследуйте клетки поля 9 × 9, релизьте лучшие гипотезы и набирайте очки.",
      },
      { property: "og:title", content: "Одиночная тренировка — Hypothesis Research" },
      {
        property: "og:description",
        content:
          "Одиночный режим Hypothesis Research: исследуйте клетки поля 9 × 9, релизьте лучшие гипотезы и набирайте очки.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Solo,
});

/** Ключ localStorage с партией тренировки: переживает перезагрузку (RS-SOLO-005). */
const SOLO_STATE_KEY = "research-solo-state";

function Solo() {
  const [resetNonce, setResetNonce] = useState(0);

  return (
    <main className="min-h-screen bg-background px-1 py-6 sm:px-6 sm:py-10">
      <div className="mx-auto flex w-full max-w-xl flex-col gap-5">
        <header className="flex flex-col gap-3 px-2">
          <div className="flex items-center justify-between gap-3">
            <Link to="/" className="text-xs text-muted-foreground transition-colors hover:text-foreground">
              ← На главную
            </Link>
            <div className="flex shrink-0 items-center gap-2">
              <HowToPlay />
              <ThemeSwitcher />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.3em] text-muted-foreground">
                Hypothesis Research v2.9
              </p>
              <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                Одиночная тренировка
              </h1>
            </div>
            <button
              type="button"
              onClick={() => {
                localStorage.removeItem(SOLO_STATE_KEY);
                setResetNonce((value) => value + 1);
              }}
              className="inline-flex h-9 items-center rounded-lg border border-input bg-card px-3 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
            >
              Начать заново
            </button>
          </div>
        </header>

        <GameBoard key={resetNonce} persistKey={SOLO_STATE_KEY} debug />
        <footer className="px-2 text-xs text-muted-foreground">Research 2.9</footer>
      </div>
    </main>
  );
}
