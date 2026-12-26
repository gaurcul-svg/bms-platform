import { BACNET_OBJECT_TYPE, getBacnetHost } from "./types";

export type DemoPointSpec = {
  name: string;
  objectType: number;
  objectInstance: number;
  kind: "SENSOR" | "SETPOINT" | "COMMAND" | "STATUS";
  unit: string;
  writable: boolean;
  minValue?: number;
  maxValue?: number;
  initialValue: number;
  // When set, this point is seeded onto the given tenant's zone (created if
  // needed) rather than left as a bare device-level point.
  tenantIndex?: number;
  zoneType?: "HVAC" | "LIGHTING";
  zoneName?: string;
};

export type DemoDeviceSpec = {
  name: string;
  equipmentType: "AHU_VAV_PANEL" | "LIGHTING_PANEL" | "CHILLER_PLANT";
  bacnetDeviceId: number;
  port: number;
  floorIndex?: number; // omitted for building-level equipment (the chiller plant)
  points: DemoPointSpec[];
};

const BASE_PORT = Number(process.env.BACNET_SIM_BASE_PORT) || 47810;

export const FLOOR_COUNT = Number(process.env.DEMO_FLOOR_COUNT) || 10;
export const TENANTS_PER_FLOOR = Number(process.env.DEMO_TENANTS_PER_FLOOR) || 10;

const TENANT_NAMES = [
  "Acme Corp", "Brightline Media", "Caldera Analytics", "Delta Logistics", "Everwood Legal",
  "Fenwick Capital", "Greenline Studio", "Harborview Consulting", "Ironclad Security", "Juniper Health",
];

function ahuDeviceForFloor(floorIndex: number, port: number): DemoDeviceSpec {
  const points: DemoPointSpec[] = [
    {
      name: "Supply Air Temp",
      objectType: BACNET_OBJECT_TYPE.ANALOG_INPUT,
      objectInstance: 1,
      kind: "SENSOR",
      unit: "degC",
      writable: false,
      initialValue: 16 + (floorIndex % 3),
    },
    {
      name: "Supply Air Temp Setpoint",
      objectType: BACNET_OBJECT_TYPE.ANALOG_OUTPUT,
      objectInstance: 1,
      kind: "SETPOINT",
      unit: "degC",
      writable: true,
      minValue: 12,
      maxValue: 24,
      initialValue: 16,
    },
    {
      name: "Supply Fan Status",
      objectType: BACNET_OBJECT_TYPE.BINARY_INPUT,
      objectInstance: 1,
      kind: "STATUS",
      unit: "bool",
      writable: false,
      initialValue: 1,
    },
    {
      name: "Supply Fan Command",
      objectType: BACNET_OBJECT_TYPE.BINARY_OUTPUT,
      objectInstance: 1,
      kind: "COMMAND",
      unit: "bool",
      writable: true,
      minValue: 0,
      maxValue: 1,
      initialValue: 1,
    },
  ];

  // One VAV/FCU terminal box per tenant on this floor.
  for (let t = 1; t <= TENANTS_PER_FLOOR; t++) {
    const tenantName = TENANT_NAMES[(t - 1) % TENANT_NAMES.length];
    points.push(
      {
        name: `${tenantName} Zone Temp`,
        objectType: BACNET_OBJECT_TYPE.ANALOG_INPUT,
        objectInstance: 100 + t,
        kind: "SENSOR",
        unit: "degC",
        writable: false,
        initialValue: 22 + (t % 4) * 0.5,
        tenantIndex: t,
        zoneType: "HVAC",
        zoneName: `${tenantName} HVAC Zone`,
      },
      {
        name: `${tenantName} Zone Setpoint`,
        objectType: BACNET_OBJECT_TYPE.ANALOG_VALUE,
        objectInstance: 100 + t,
        kind: "SETPOINT",
        unit: "degC",
        writable: true,
        minValue: 18,
        maxValue: 28,
        initialValue: 22,
        tenantIndex: t,
        zoneType: "HVAC",
        zoneName: `${tenantName} HVAC Zone`,
      },
      {
        name: `${tenantName} VAV Damper Position`,
        objectType: BACNET_OBJECT_TYPE.ANALOG_OUTPUT,
        objectInstance: 200 + t,
        kind: "STATUS",
        unit: "percent",
        writable: false,
        initialValue: 50,
        tenantIndex: t,
        zoneType: "HVAC",
        zoneName: `${tenantName} HVAC Zone`,
      },
    );
  }

  return {
    name: `Floor ${floorIndex} AHU/VAV Panel`,
    equipmentType: "AHU_VAV_PANEL",
    bacnetDeviceId: 100 + floorIndex,
    port,
    floorIndex,
    points,
  };
}

function lightingDeviceForFloor(floorIndex: number, port: number): DemoDeviceSpec {
  const points: DemoPointSpec[] = [];

  for (let t = 1; t <= TENANTS_PER_FLOOR; t++) {
    const tenantName = TENANT_NAMES[(t - 1) % TENANT_NAMES.length];
    points.push(
      {
        name: `${tenantName} Lighting Status`,
        objectType: BACNET_OBJECT_TYPE.BINARY_INPUT,
        objectInstance: t,
        kind: "STATUS",
        unit: "bool",
        writable: false,
        initialValue: 1,
        tenantIndex: t,
        zoneType: "LIGHTING",
        zoneName: `${tenantName} Lighting Zone`,
      },
      {
        name: `${tenantName} Lighting Command`,
        objectType: BACNET_OBJECT_TYPE.BINARY_OUTPUT,
        objectInstance: t,
        kind: "COMMAND",
        unit: "bool",
        writable: true,
        minValue: 0,
        maxValue: 1,
        initialValue: 1,
        tenantIndex: t,
        zoneType: "LIGHTING",
        zoneName: `${tenantName} Lighting Zone`,
      },
    );
  }

  return {
    name: `Floor ${floorIndex} Lighting Panel`,
    equipmentType: "LIGHTING_PANEL",
    bacnetDeviceId: 300 + floorIndex,
    port,
    floorIndex,
    points,
  };
}

function chillerPlantDevice(port: number): DemoDeviceSpec {
  const points: DemoPointSpec[] = [];
  const chillerCount = 2;

  for (let c = 1; c <= chillerCount; c++) {
    points.push(
      {
        name: `Chiller ${c} CHW Supply Temp`,
        objectType: BACNET_OBJECT_TYPE.ANALOG_INPUT,
        objectInstance: c,
        kind: "SENSOR",
        unit: "degC",
        writable: false,
        initialValue: 9,
      },
      {
        name: `Chiller ${c} CHW Setpoint`,
        objectType: BACNET_OBJECT_TYPE.ANALOG_OUTPUT,
        objectInstance: c,
        kind: "SETPOINT",
        unit: "degC",
        writable: true,
        minValue: 4,
        maxValue: 12,
        initialValue: 7,
      },
      {
        name: `Chiller ${c} Enable`,
        objectType: BACNET_OBJECT_TYPE.BINARY_OUTPUT,
        objectInstance: c,
        kind: "COMMAND",
        unit: "bool",
        writable: true,
        minValue: 0,
        maxValue: 1,
        initialValue: 1,
      },
      {
        name: `Chiller ${c} Status`,
        objectType: BACNET_OBJECT_TYPE.BINARY_INPUT,
        objectInstance: c,
        kind: "STATUS",
        unit: "bool",
        writable: false,
        initialValue: 1,
      },
      {
        name: `Chiller ${c} Load`,
        objectType: BACNET_OBJECT_TYPE.ANALOG_VALUE,
        objectInstance: c,
        kind: "SENSOR",
        unit: "percent",
        writable: false,
        initialValue: 60,
      },
    );
  }

  points.push(
    {
      name: "Condenser Water Supply Temp",
      objectType: BACNET_OBJECT_TYPE.ANALOG_INPUT,
      objectInstance: 10,
      kind: "SENSOR",
      unit: "degC",
      writable: false,
      initialValue: 29,
    },
    {
      name: "Primary CHW Pump Command",
      objectType: BACNET_OBJECT_TYPE.BINARY_OUTPUT,
      objectInstance: 10,
      kind: "COMMAND",
      unit: "bool",
      writable: true,
      minValue: 0,
      maxValue: 1,
      initialValue: 1,
    },
    {
      name: "Primary CHW Pump Status",
      objectType: BACNET_OBJECT_TYPE.BINARY_INPUT,
      objectInstance: 10,
      kind: "STATUS",
      unit: "bool",
      writable: false,
      initialValue: 1,
    },
    {
      name: "Condenser Water Pump Command",
      objectType: BACNET_OBJECT_TYPE.BINARY_OUTPUT,
      objectInstance: 11,
      kind: "COMMAND",
      unit: "bool",
      writable: true,
      minValue: 0,
      maxValue: 1,
      initialValue: 1,
    },
    {
      name: "Plant Total Load",
      objectType: BACNET_OBJECT_TYPE.ANALOG_VALUE,
      objectInstance: 20,
      kind: "SENSOR",
      unit: "percent",
      writable: false,
      initialValue: 55,
    },
  );

  return {
    name: "Central Chiller Plant Controller",
    equipmentType: "CHILLER_PLANT",
    bacnetDeviceId: 900,
    port,
    points,
  };
}

function buildDemoFleet(): DemoDeviceSpec[] {
  const devices: DemoDeviceSpec[] = [];
  let port = BASE_PORT;

  for (let floor = 1; floor <= FLOOR_COUNT; floor++) {
    devices.push(ahuDeviceForFloor(floor, port++));
    devices.push(lightingDeviceForFloor(floor, port++));
  }
  devices.push(chillerPlantDevice(port++));

  return devices;
}

export const DEMO_FLEET: DemoDeviceSpec[] = buildDemoFleet();
export const TENANT_NAMES_LIST = TENANT_NAMES;
export const DEMO_BACNET_HOST = getBacnetHost();
export const GATEWAY_CLIENT_PORT = BASE_PORT + 500;
