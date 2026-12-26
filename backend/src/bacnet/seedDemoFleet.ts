import { prisma } from "../lib/prisma";
import { DEMO_BACNET_HOST, DEMO_FLEET } from "./demoFleet";
import { OBJECT_TYPE_TO_PRISMA } from "./types";

/**
 * Ensures the demo building has Device/Point rows matching DEMO_FLEET.
 * Idempotent — safe to run on every boot. In production this is replaced by
 * a commissioning step where an engineer registers each real DDC panel's IP,
 * BACnet device instance and object list.
 */
export async function seedDemoFleet() {
  let building = await prisma.building.findFirst({ orderBy: { createdAt: "asc" } });
  if (!building) {
    building = await prisma.building.create({
      data: { name: "Voltcoil Tower", address: "1 Voltcoil Plaza" },
    });
  }

  for (const deviceSpec of DEMO_FLEET) {
    const device = await prisma.device.upsert({
      where: { buildingId_name: { buildingId: building.id, name: deviceSpec.name } },
      update: {
        host: DEMO_BACNET_HOST,
        port: deviceSpec.port,
        bacnetDeviceId: deviceSpec.bacnetDeviceId,
        equipmentType: deviceSpec.equipmentType,
      },
      create: {
        buildingId: building.id,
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
        },
        create: {
          deviceId: device.id,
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
