import type { Server as HttpServer } from "http";
import { Server as SocketIoServer } from "socket.io";
import { verifyToken } from "../lib/jwt";
import type { PointUpdateEvent, AlarmEvent } from "../bacnet/gateway";

/**
 * Pushes live point values and alarms to the dashboard over WebSocket so
 * staff see field telemetry update in real time instead of polling the REST
 * API. Each client authenticates with the same JWT used for REST calls and
 * joins a room per building.
 */
export function createRealtimeServer(httpServer: HttpServer) {
  const io = new SocketIoServer(httpServer, { cors: { origin: "*" } });

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token as string | undefined;
    if (!token) return next(new Error("Missing auth token"));
    try {
      verifyToken(token);
      next();
    } catch {
      next(new Error("Invalid or expired token"));
    }
  });

  io.on("connection", (socket) => {
    socket.on("subscribe", (buildingId: string) => {
      if (typeof buildingId === "string") {
        socket.join(`building:${buildingId}`);
      }
    });
  });

  return {
    io,
    emitPointUpdate(event: PointUpdateEvent) {
      io.to(`building:${event.buildingId}`).emit("point:update", event);
    },
    emitAlarm(event: AlarmEvent) {
      io.to(`building:${event.buildingId}`).emit("alarm:update", event);
    },
  };
}

export type RealtimeServer = ReturnType<typeof createRealtimeServer>;
