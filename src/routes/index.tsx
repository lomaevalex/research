import { createFileRoute } from "@tanstack/react-router";

import { ResearchBoard } from "@/components/ResearchBoard";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Hypothesis Research — поле продуктовых гипотез" },
      {
        name: "description",
        content:
          "Игровое поле 9 × 9 из продуктовых гипотез: генерация связного дерева удачных гипотез и отладочный режим.",
      },
      { property: "og:title", content: "Hypothesis Research — поле продуктовых гипотез" },
      {
        property: "og:description",
        content:
          "Игровое поле 9 × 9 из продуктовых гипотез: генерация связного дерева удачных гипотез и отладочный режим.",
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
            Пространство продуктовых гипотез 9 × 9. Центр E5 — точка отсчёта, вокруг него растёт
            связное дерево удачных гипотез.
          </p>
        </header>

        <ResearchBoard />
      </div>
    </main>
  );
}
