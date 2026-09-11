import { Link, createFileRoute } from "@tanstack/react-router";

import { GameBoard } from "@/components/GameBoard";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Hypothesis Research — исследуй и релизь гипотезы" },
      {
        name: "description",
        content:
          "Одиночная игра по продуктовым гипотезам: исследуйте клетки поля 9 × 9, релизьте лучшие гипотезы и набирайте очки.",
      },
      { property: "og:title", content: "Hypothesis Research — исследуй и релизь гипотезы" },
      {
        property: "og:description",
        content:
          "Одиночная игра по продуктовым гипотезам: исследуйте клетки поля 9 × 9, релизьте лучшие гипотезы и набирайте очки.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <main className="min-h-screen bg-background px-3 py-6 sm:px-6 sm:py-10">
      <div className="mx-auto flex w-full max-w-xl flex-col gap-5">
        <header className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Hypothesis Research
          </h1>
          <p className="text-sm text-muted-foreground">
            Исследуйте пространство гипотез вокруг центра E5 и релизьте лучшие из них.{" "}
            <Link to="/debug" className="font-semibold underline">
              Отладка поля
            </Link>
          </p>
        </header>

        <GameBoard />
      </div>
    </main>
  );
}
