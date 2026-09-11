import { createFileRoute } from "@tanstack/react-router";

import { HostError, createHostSession, hostView } from "@/lib/multiplayer-store";

export const Route = createFileRoute("/api/host/create")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = (await request.json().catch(() => ({}))) as {
          researchMoves?: number;
          developmentMoves?: number;
          gameLength?: number;
        };
        try {
          const session = createHostSession({
            ...(body.researchMoves !== undefined ? { researchMoves: Number(body.researchMoves) } : {}),
            ...(body.developmentMoves !== undefined
              ? { developmentMoves: Number(body.developmentMoves) }
              : {}),
            ...(body.gameLength !== undefined ? { gameLength: Number(body.gameLength) } : {}),
          });
          return Response.json(
            { hostToken: session.hostToken, ...hostView(session) },
            { headers: { "cache-control": "no-store" } },
          );
        } catch (error) {
          if (error instanceof HostError) {
            return Response.json({ error: error.message }, { status: 400 });
          }
          throw error;
        }
      },
    },
  },
});
