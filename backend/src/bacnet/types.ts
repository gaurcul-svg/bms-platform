// BACnet object-type / property constants used by both the simulated DDC
// controllers and our gateway client. Kept separate from node-bacnet's own
// enum module so the rest of the codebase doesn't need to know its shape.
export const BACNET_OBJECT_TYPE: Record<string, number> = {
  ANALOG_INPUT: 0,
  ANALOG_OUTPUT: 1,
  ANALOG_VALUE: 2,
  BINARY_INPUT: 3,
  BINARY_OUTPUT: 4,
  BINARY_VALUE: 5,
  DEVICE: 8,
};

export const OBJECT_TYPE_TO_PRISMA: Record<number, string> = {
  0: "ANALOG_INPUT",
  1: "ANALOG_OUTPUT",
  2: "ANALOG_VALUE",
  3: "BINARY_INPUT",
  4: "BINARY_OUTPUT",
  5: "BINARY_VALUE",
};

export const PRISMA_TO_OBJECT_TYPE: Record<string, number> = {
  ANALOG_INPUT: 0,
  ANALOG_OUTPUT: 1,
  ANALOG_VALUE: 2,
  BINARY_INPUT: 3,
  BINARY_OUTPUT: 4,
  BINARY_VALUE: 5,
};

export const BACNET_PROPERTY_ID = {
  PRESENT_VALUE: 85,
  OBJECT_NAME: 77,
  UNITS: 117,
};

export const BACNET_APPLICATION_TAG = {
  BOOLEAN: 1,
  REAL: 4,
  ENUMERATED: 9,
};

export function isBinaryObjectType(objectType: number): boolean {
  return objectType === BACNET_OBJECT_TYPE.BINARY_INPUT ||
    objectType === BACNET_OBJECT_TYPE.BINARY_OUTPUT ||
    objectType === BACNET_OBJECT_TYPE.BINARY_VALUE;
}

import os from "os";

// node-bacnet refuses to process any service request whose sender address is
// 127.0.0.1 (it assumes that's an echo of its own broadcast). Since our
// simulated DDC panels and our gateway both run in this same container, we
// bind everything to the container's real interface address instead of
// loopback so genuine BACnet/IP unicast traffic flows between them.
export function getBacnetHost(): string {
  if (process.env.BACNET_HOST) return process.env.BACNET_HOST;
  const interfaces = os.networkInterfaces();
  for (const entries of Object.values(interfaces)) {
    for (const entry of entries ?? []) {
      if (entry.family === "IPv4" && !entry.internal) {
        return entry.address;
      }
    }
  }
  return "127.0.0.1";
}

export type SimulatedPointDefinition = {
  objectType: number;
  objectInstance: number;
  name: string;
  initialValue: number;
  writable: boolean;
};
