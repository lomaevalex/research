import { createFileRoute } from "@tanstack/react-router";

import { MoveError, getOrCreateSession, release, toPublicState } from "@/lib/game-store";

export const Route = createFileRoute("/api/game/release")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = (await request.json().catch(() => ({}))) as {
          playerId?: string;
          index?: number;
          moveSeq?: number;
        };
        const session = getOrCreateSession(body.playerId ?? null);
        try {
          release(session, Number(body.index), Number(body.moveSeq));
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
