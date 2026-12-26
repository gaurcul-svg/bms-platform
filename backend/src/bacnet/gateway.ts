import Bacnet from "node-bacnet";
import { prisma } from "../lib/prisma";
import { DEMO_BACNET_HOST, GATEWAY_CLIENT_PORT } from "./demoFleet";
import { BACNET_APPLICATION_TAG, BACNET_PROPERTY_ID, isBinaryObjectType, PRISMA_TO_OBJECT_TYPE } from "./types";

export type PointUpdateEvent = {
  pointId: string;
  deviceId: string;
  buildingId: string;
  presentValue: number;
  updatedAt: string;
};

export type AlarmEvent = {
  id: string;
  pointId: string;
  buildingId: string;
  type: string;
  severity: string;
  message: string;
  active: boolean;
};

type Listener = {
  onPointUpdate?: (event: PointUpdateEvent) => void;
  onAlarm?: (event: AlarmEvent) => void;
};

/**
 * BACnet confirmed-service requests are tagged with a 1-byte invoke ID
 * (0-255); node-bacnet recycles that counter per client instance. At
 * building scale (hundreds of points polled every sweep) firing every
 * read/write at once would wrap the ID space and silently drop/misroute
 * responses. This limiter caps how many requests are in flight on our one
 * client socket at a time, well under that 256 ceiling.
 */
class ConcurrencyLimiter {
  private active = 0;
  private queue: Array<() => void> = [];
  constructor(private readonly max: number) {}

  async run<T>(fn: () => Promise<T>): Promise<T> {
    if (this.active >= this.max) {
      await new Promise<void>((resolve) => this.queue.push(resolve));
    }
    this.active++;
    try {
      return await fn();
    } finally {
      this.active--;
      this.queue.shift()?.();
    }
  }
}

/**
 * The DDC/field integration gateway: this is the only part of the backend
 * that speaks BACnet/IP. It polls present-value on every registered Point
 * over the wire (readProperty) and relays control commands down to field
 * controllers (writeProperty). Swapping the simulated fleet for a real
 * building's DDC panels means changing Device.host/Device.port in the
 * database — this module's logic is unchanged.
 */
export class BacnetGateway {
  private client: any;
  private listener: Listener = {};
  private limiter = new ConcurrencyLimiter(32);
  // Separate, much tighter cap on concurrent database operations: free-tier
  // Postgres allows only a handful of connections, and firing an update per
  // point (plus history/alarm checks) for hundreds of points at once was
  // exhausting Prisma's pool and starving unrelated requests like login.
  private dbLimiter = new ConcurrencyLimiter(8);

  constructor() {
    this.client = new Bacnet({ port: GATEWAY_CLIENT_PORT, interface: DEMO_BACNET_HOST, apduTimeout: 4000 });
    this.client.on("error", (err: Error) => {
      console.error("[bacnet-gateway] transport error:", err.message);
    });
  }

  on(listener: Listener) {
    this.listener = { ...this.listener, ...listener };
  }

  private readPresentValue(host: string, port: number, objectType: number, objectInstance: number): Promise<number> {
    return this.limiter.run(
      () =>
        new Promise((resolve, reject) => {
          this.client.readProperty(
            `${host}:${port}`,
            { type: objectType, instance: objectInstance },
            BACNET_PROPERTY_ID.PRESENT_VALUE,
            {},
            (err: Error | null, result: any) => {
              if (err) return reject(err);
              const value = result?.values?.[0]?.value;
              if (typeof value !== "number") return reject(new Error("Malformed BACnet response"));
              resolve(value);
            },
          );
        }),
    );
  }

  private writePresentValue(
    host: string,
    port: number,
    objectType: number,
    objectInstance: number,
    value: number,
  ): Promise<void> {
    return this.limiter.run(
      () =>
        new Promise((resolve, reject) => {
          const tag = isBinaryObjectType(objectType) ? BACNET_APPLICATION_TAG.ENUMERATED : BACNET_APPLICATION_TAG.REAL;
          this.client.writeProperty(
            `${host}:${port}`,
            { type: objectType, instance: objectInstance },
            BACNET_PROPERTY_ID.PRESENT_VALUE,
            [{ type: tag, value }],
            {},
            (err: Error | null) => {
              if (err) return reject(err);
              resolve();
            },
          );
        }),
    );
  }

  /**
   * One polling sweep across every known point. Devices are polled
   * concurrently (each physical DDC panel is an independent round-trip), and
   * points within a device are also read concurrently, so a building's worth
   * of equipment (dozens of panels, hundreds of points) completes well
   * within the poll interval instead of one giant serial queue.
   */
  async pollOnce() {
    const devices = await prisma.device.findMany({ include: { points: true } });
    await Promise.all(devices.map((device) => this.pollDevice(device)));
  }

  private async pollDevice(device: Awaited<ReturnType<typeof prisma.device.findMany>>[number] & { points: any[] }) {
    const results = await Promise.all(
      device.points.map(async (point) => {
        try {
          const value = await this.readPresentValue(
            device.host,
            device.port,
            PRISMA_TO_OBJECT_TYPE[point.objectType],
            point.objectInstance,
          );
          const previous = point.presentValue;
          await this.dbLimiter.run(() => prisma.point.update({ where: { id: point.id }, data: { presentValue: value } }));

          if (previous === null || Math.abs(previous - value) > 0.02) {
            await this.dbLimiter.run(() => prisma.pointHistory.create({ data: { pointId: point.id, value } }));
          }

          this.listener.onPointUpdate?.({
            pointId: point.id,
            deviceId: device.id,
            buildingId: device.buildingId,
            presentValue: value,
            updatedAt: new Date().toISOString(),
          });

          await this.evaluateAlarms(point.id, device.buildingId, point.minValue, point.maxValue, value);
          return true;
        } catch (err) {
          return false;
        }
      }),
    );

    const deviceReachable = device.points.length === 0 || results.some(Boolean);
    const newStatus = deviceReachable ? "ONLINE" : "OFFLINE";
    await this.dbLimiter.run(async () => {
      if (device.status !== newStatus) {
        await prisma.device.update({
          where: { id: device.id },
          data: { status: newStatus, lastSeenAt: deviceReachable ? new Date() : device.lastSeenAt },
        });
      } else if (deviceReachable) {
        await prisma.device.update({ where: { id: device.id }, data: { lastSeenAt: new Date() } });
      }
    });
  }

  private async evaluateAlarms(pointId: string, buildingId: string, min: number | null, max: number | null, value: number) {
    const outOfRange = (min !== null && value < min) || (max !== null && value > max);
    const existing = await this.dbLimiter.run(() => prisma.alarm.findFirst({ where: { pointId, active: true } }));

    if (outOfRange && !existing) {
      const type = min !== null && value < min ? "LOW_LIMIT" : "HIGH_LIMIT";
      const alarm = await this.dbLimiter.run(() =>
        prisma.alarm.create({
          data: {
            pointId,
            type,
            severity: "HIGH",
            message: `Value ${value.toFixed(2)} is outside the configured range`,
          },
        }),
      );
      this.listener.onAlarm?.({ id: alarm.id, pointId, buildingId, type, severity: alarm.severity, message: alarm.message, active: true });
    } else if (!outOfRange && existing) {
      await this.dbLimiter.run(() =>
        prisma.alarm.update({ where: { id: existing.id }, data: { active: false, clearedAt: new Date() } }),
      );
      this.listener.onAlarm?.({ id: existing.id, pointId, buildingId, type: existing.type, severity: existing.severity, message: existing.message, active: false });
    }
  }

  startPolling(intervalMs = 3000) {
    this.pollOnce().catch((err) => console.error("[bacnet-gateway] poll failed:", err));
    return setInterval(() => {
      this.pollOnce().catch((err) => console.error("[bacnet-gateway] poll failed:", err));
    }, intervalMs);
  }

  /**
   * Writes a setpoint/command down to the field controller. Bounds and
   * writability are enforced here, server-side, before anything reaches the
   * wire — a UI bug or a stale cache can never bypass equipment safe limits.
   */
  async writePoint(pointId: string, requestedValue: number, userId: string): Promise<{ status: "APPLIED" | "REJECTED"; reason?: string }> {
    const point = await prisma.point.findUnique({ where: { id: pointId }, include: { device: true } });
    if (!point) throw new Error("Point not found");

    let reason: string | undefined;
    if (!point.writable) {
      reason = "Point is read-only";
    } else if (point.minValue !== null && requestedValue < point.minValue) {
      reason = `Value below minimum (${point.minValue})`;
    } else if (point.maxValue !== null && requestedValue > point.maxValue) {
      reason = `Value above maximum (${point.maxValue})`;
    }

    if (reason) {
      await prisma.controlCommand.create({
        data: {
          pointId,
          issuedById: userId,
          requestedValue,
          previousValue: point.presentValue,
          status: "REJECTED",
          reason,
        },
      });
      return { status: "REJECTED", reason };
    }

    try {
      await this.writePresentValue(
        point.device.host,
        point.device.port,
        PRISMA_TO_OBJECT_TYPE[point.objectType],
        point.objectInstance,
        requestedValue,
      );
    } catch (err) {
      const failReason = `Write failed: ${(err as Error).message}`;
      await prisma.controlCommand.create({
        data: {
          pointId,
          issuedById: userId,
          requestedValue,
          previousValue: point.presentValue,
          status: "REJECTED",
          reason: failReason,
        },
      });
      return { status: "REJECTED", reason: failReason };
    }

    await prisma.point.update({ where: { id: pointId }, data: { presentValue: requestedValue } });
    await prisma.pointHistory.create({ data: { pointId, value: requestedValue } });
    await prisma.controlCommand.create({
      data: {
        pointId,
        issuedById: userId,
        requestedValue,
        previousValue: point.presentValue,
        status: "APPLIED",
      },
    });

    this.listener.onPointUpdate?.({
      pointId,
      deviceId: point.deviceId,
      buildingId: point.device.buildingId,
      presentValue: requestedValue,
      updatedAt: new Date().toISOString(),
    });

    return { status: "APPLIED" };
  }

  close() {
    this.client.close();
  }
}
