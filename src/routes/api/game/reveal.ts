import { createFileRoute } from "@tanstack/react-router";

import { getOrCreateSession, revealBoard, toPublicState } from "@/lib/game-store";

/** Отладочный метод: возвращает полное поле текущей сессии. */
export const Route = createFileRoute("/api/game/reveal")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = (await request.json().catch(() => ({}))) as { playerId?: string };
        const session = getOrCreateSession(body.playerId ?? null);
        const state = toPublicState(session);
        return Response.json(
          { ...state, revealed: revealBoard(session) },
          { headers: { "cache-control": "no-store" } },
        );
      },
    },
  },
});
