import { createFileRoute } from "@tanstack/react-router";

import { MoveError, getOrCreateSession, research, toPublicState } from "@/lib/game-store";

export const Route = createFileRoute("/api/game/research")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = (await request.json().catch(() => ({}))) as {
          playerId?: string;
          index?: number;
        };
        const session = getOrCreateSession(body.playerId ?? null);
        try {
          research(session, Number(body.index));
        } catch (error) {
          if (error instanceof MoveError) {
            return Response.json(
              { error: error.message, state: toPublicState(session) },
              { status: 400, headers: { "cache-control": "no-store" } },
            );
          }
          throw error;
        }
        return Response.json(toPublicState(session), {
          headers: { "cache-control": "no-store" },
        });
      },
    },
  },
});
