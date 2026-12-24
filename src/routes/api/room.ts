import { createFileRoute } from "@tanstack/react-router";
import {
  RoomError,
  cleanupRooms,
  createRoom,
  deleteRoom,
  findPlayer,
  finishRoom,
  fullView,
  getRoom,
  joinRoom,
  playerStatus,
  reportProgress,
  requireHost,
  startRoom,
} from "@/lib/rooms.server";

const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "cache-control": "no-store" } });

function fail(e: unknown) {
  if (e instanceof RoomError) return json({ error: e.message }, e.status);
  return json({ error: "Ошибка сервера" }, 500);
}

export const Route = createFileRoute("/api/room")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          cleanupRooms();
          const url = new URL(request.url);
          const room = getRoom(url.searchParams.get("room") ?? "");
          if (url.searchParams.get("kind") === "full") {
            requireHost(room, url.searchParams.get("host"));
            return json(fullView(room));
          }
          const token = url.searchParams.get("token");
          const player = token ? room.players.find((p) => p.token === token) : undefined;
          return json(playerStatus(room, player));
        } catch (e) {
          return fail(e);
        }
      },
      POST: async ({ request }) => {
        try {
          const body = (await request.json().catch(() => ({}))) as {
            action?: string; config?: Record<string, number>; room?: string; name?: string;
            hostToken?: string; token?: string; cycleScores?: unknown; finished?: unknown; metric?: unknown;
          };
          const action = String(body.action ?? "");
          if (action === "create") {
            const room = createRoom(body.config);
            return json({
              room: room.code,
              hostToken: room.hostToken,
              phase: room.phase,
              version: room.version,
            });
          }
          const room = getRoom(String(body.room ?? ""));
          switch (action) {
            case "join": {
              const { player, reconnected } = joinRoom(room, String(body.name ?? ""), body.token);
              return json({
                token: player.token,
                name: player.name,
                phase: room.phase,
                version: room.version,
                reconnected,
              });
            }
            case "start":
              requireHost(room, body.hostToken);
              startRoom(room, body.config);
              return json({ phase: room.phase, version: room.version });
            case "report": {
              const p = findPlayer(room, body.token);
              reportProgress(room, p, body);
              return json({ phase: room.phase, version: room.version });
            }
            case "finish":
              requireHost(room, body.hostToken);
              finishRoom(room);
              return json({ phase: room.phase, version: room.version });
            case "delete":
              requireHost(room, body.hostToken);
              deleteRoom(room.code);
              return json({ deleted: true });
            default:
              return json({ error: "Неизвестное действие" }, 400);
          }
        } catch (e) {
          return fail(e);
        }
      },
    },
  },
});
