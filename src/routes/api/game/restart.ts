import { createFileRoute } from "@tanstack/react-router";

import { getOrCreateSession, resetSession, toPublicState } from "@/lib/game-store";

export const Route = createFileRoute("/api/game/restart")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = (await request.json().catch(() => ({}))) as { playerId?: string };
        const session = getOrCreateSession(body.playerId ?? null);
        return Response.json(toPublicState(resetSession(session)), {
          headers: { "cache-control": "no-store" },
        });
      },
    },
  },
});
