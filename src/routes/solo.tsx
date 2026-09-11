import { Link, createFileRoute } from "@tanstack/react-router";

import { GameBoard } from "@/components/GameBoard";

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

function Solo() {
  return (
    <main className="min-h-screen bg-background px-1 py-6 sm:px-6 sm:py-10">
      <div className="mx-auto flex w-full max-w-xl flex-col gap-5">
        <header className="space-y-1 px-2">
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Одиночная тренировка
          </h1>
          <p className="text-sm text-muted-foreground">
            Версия 4.1 ·{" "}
            <Link to="/" className="underline">
              на главную
            </Link>
          </p>
        </header>

        <GameBoard />
      </div>
    </main>
  );
}
