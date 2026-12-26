import { prisma } from "../lib/prisma";
import { DEMO_BACNET_HOST, DEMO_FLEET, TENANT_NAMES_LIST, TENANTS_PER_FLOOR } from "./demoFleet";
import { OBJECT_TYPE_TO_PRISMA } from "./types";

/**
 * Ensures the demo building has the full Floor/Tenant/Zone/Device/Point
 * hierarchy matching DEMO_FLEET. Idempotent — safe to run on every boot. In
 * production this is replaced by a commissioning step where an engineer
 * registers each real DDC panel's IP, BACnet device instance and object
 * list, and the building's actual floor/tenant layout.
 */
export async function seedDemoFleet() {
  let building = await prisma.building.findFirst({ orderBy: { createdAt: "asc" } });
  if (!building) {
    building = await prisma.building.create({
      data: { name: "Voltcoil Tower", address: "1 Voltcoil Plaza" },
    });
  }

  // Previous increments seeded a smaller/differently-shaped demo fleet. Clean
  // up any devices that no longer match the current DEMO_FLEET so the live
  // demo doesn't end up with stale orphaned equipment alongside the new one.
  const currentNames = new Set(DEMO_FLEET.map((d) => d.name));
  const staleDevices = await prisma.device.findMany({
    where: { buildingId: building.id, name: { notIn: Array.from(currentNames) } },
    select: { id: true },
  });
  if (staleDevices.length > 0) {
    const staleDeviceIds = staleDevices.map((d) => d.id);
    const stalePoints = await prisma.point.findMany({ where: { deviceId: { in: staleDeviceIds } }, select: { id: true } });
    const stalePointIds = stalePoints.map((p) => p.id);
    await prisma.pointHistory.deleteMany({ where: { pointId: { in: stalePointIds } } });
    await prisma.controlCommand.deleteMany({ where: { pointId: { in: stalePointIds } } });
    await prisma.alarm.deleteMany({ where: { pointId: { in: stalePointIds } } });
    await prisma.point.deleteMany({ where: { id: { in: stalePointIds } } });
    await prisma.device.deleteMany({ where: { id: { in: staleDeviceIds } } });
  }

  const floorCache = new Map<number, string>();
  const tenantCache = new Map<string, string>(); // `${floorIndex}:${tenantIndex}` -> tenantId
  const zoneCache = new Map<string, string>(); // `${tenantId}:${zoneName}:${zoneType}` -> zoneId

  async function getFloor(floorIndex: number) {
    const cached = floorCache.get(floorIndex);
    if (cached) return cached;
    const name = `Floor ${floorIndex}`;
    const floor = await prisma.floor.upsert({
      where: { buildingId_name: { buildingId: building!.id, name } },
      update: {},
      create: { buildingId: building!.id, name, sortOrder: floorIndex },
    });
    floorCache.set(floorIndex, floor.id);
    return floor.id;
  }

  async function getTenant(floorIndex: number, tenantIndex: number) {
    const key = `${floorIndex}:${tenantIndex}`;
    const cached = tenantCache.get(key);
    if (cached) return cached;
    const floorId = await getFloor(floorIndex);
    const name = TENANT_NAMES_LIST[(tenantIndex - 1) % TENANT_NAMES_LIST.length];
    const tenant = await prisma.tenant.upsert({
      where: { floorId_name: { floorId, name } },
      update: {},
      create: { floorId, name, suite: `Suite ${floorIndex}0${tenantIndex}` },
    });
    tenantCache.set(key, tenant.id);
    return tenant.id;
  }

  async function getZone(floorIndex: number, tenantIndex: number, zoneName: string, zoneType: string) {
    const tenantId = await getTenant(floorIndex, tenantIndex);
    const key = `${tenantId}:${zoneName}:${zoneType}`;
    const cached = zoneCache.get(key);
    if (cached) return cached;
    const zone = await prisma.zone.upsert({
      where: { tenantId_name_zoneType: { tenantId, name: zoneName, zoneType } },
      update: {},
      create: { tenantId, name: zoneName, zoneType },
    });
    zoneCache.set(key, zone.id);
    return zone.id;
  }

  for (const deviceSpec of DEMO_FLEET) {
    const floorId = deviceSpec.floorIndex ? await getFloor(deviceSpec.floorIndex) : null;

    const device = await prisma.device.upsert({
      where: { buildingId_name: { buildingId: building.id, name: deviceSpec.name } },
      update: {
        host: DEMO_BACNET_HOST,
        port: deviceSpec.port,
        bacnetDeviceId: deviceSpec.bacnetDeviceId,
        equipmentType: deviceSpec.equipmentType,
        floorId,
      },
      create: {
        buildingId: building.id,
        floorId,
        name: deviceSpec.name,
        equipmentType: deviceSpec.equipmentType,
        protocol: "BACNET_IP",
        host: DEMO_BACNET_HOST,
        port: deviceSpec.port,
        bacnetDeviceId: deviceSpec.bacnetDeviceId,
        status: "OFFLINE",
      },
    });

    for (const pointSpec of deviceSpec.points) {
      const zoneId =
        pointSpec.tenantIndex && pointSpec.zoneType && pointSpec.zoneName && deviceSpec.floorIndex
          ? await getZone(deviceSpec.floorIndex, pointSpec.tenantIndex, pointSpec.zoneName, pointSpec.zoneType)
          : null;

      await prisma.point.upsert({
        where: {
          deviceId_objectType_objectInstance: {
            deviceId: device.id,
            objectType: OBJECT_TYPE_TO_PRISMA[pointSpec.objectType] as any,
            objectInstance: pointSpec.objectInstance,
          },
        },
        update: {
          name: pointSpec.name,
          kind: pointSpec.kind,
          unit: pointSpec.unit,
          writable: pointSpec.writable,
          minValue: pointSpec.minValue ?? null,
          maxValue: pointSpec.maxValue ?? null,
          zoneId,
        },
        create: {
          deviceId: device.id,
          zoneId,
          name: pointSpec.name,
          objectType: OBJECT_TYPE_TO_PRISMA[pointSpec.objectType] as any,
          objectInstance: pointSpec.objectInstance,
          kind: pointSpec.kind,
          unit: pointSpec.unit,
          writable: pointSpec.writable,
          minValue: pointSpec.minValue ?? null,
          maxValue: pointSpec.maxValue ?? null,
          presentValue: pointSpec.initialValue,
        },
      });
    }
  }

  return building;
}

export { TENANTS_PER_FLOOR };
