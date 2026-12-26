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
};

export type DemoDeviceSpec = {
  name: string;
  equipmentType: "AHU" | "CHILLER" | "ZONE_CONTROLLER";
  bacnetDeviceId: number;
  port: number;
  points: DemoPointSpec[];
};

const BASE_PORT = Number(process.env.BACNET_SIM_BASE_PORT) || 47810;

function ahu(name: string, bacnetDeviceId: number, port: number, startTemp: number): DemoDeviceSpec {
  return {
    name,
    equipmentType: "AHU",
    bacnetDeviceId,
    port,
    points: [
      {
        name: "Supply Air Temp",
        objectType: BACNET_OBJECT_TYPE.ANALOG_INPUT,
        objectInstance: 1,
        kind: "SENSOR",
        unit: "degC",
        writable: false,
        initialValue: startTemp,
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
    ],
  };
}

function zone(name: string, bacnetDeviceId: number, port: number, startTemp: number): DemoDeviceSpec {
  return {
    name,
    equipmentType: "ZONE_CONTROLLER",
    bacnetDeviceId,
    port,
    points: [
      {
        name: "Zone Temp",
        objectType: BACNET_OBJECT_TYPE.ANALOG_INPUT,
        objectInstance: 1,
        kind: "SENSOR",
        unit: "degC",
        writable: false,
        initialValue: startTemp,
      },
      {
        name: "Zone Temp Setpoint",
        objectType: BACNET_OBJECT_TYPE.ANALOG_VALUE,
        objectInstance: 1,
        kind: "SETPOINT",
        unit: "degC",
        writable: true,
        minValue: 18,
        maxValue: 28,
        initialValue: 22,
      },
      {
        name: "Occupancy",
        objectType: BACNET_OBJECT_TYPE.BINARY_INPUT,
        objectInstance: 2,
        kind: "STATUS",
        unit: "bool",
        writable: false,
        initialValue: 1,
      },
    ],
  };
}

export const DEMO_FLEET: DemoDeviceSpec[] = [
  ahu("AHU-1 DDC Controller", 101, BASE_PORT, 18),
  ahu("AHU-2 DDC Controller", 102, BASE_PORT + 1, 19),
  {
    name: "Chiller Plant Controller",
    equipmentType: "CHILLER",
    bacnetDeviceId: 201,
    port: BASE_PORT + 2,
    points: [
      {
        name: "Chilled Water Supply Temp",
        objectType: BACNET_OBJECT_TYPE.ANALOG_INPUT,
        objectInstance: 1,
        kind: "SENSOR",
        unit: "degC",
        writable: false,
        initialValue: 9,
      },
      {
        name: "Chilled Water Setpoint",
        objectType: BACNET_OBJECT_TYPE.ANALOG_OUTPUT,
        objectInstance: 1,
        kind: "SETPOINT",
        unit: "degC",
        writable: true,
        minValue: 4,
        maxValue: 12,
        initialValue: 7,
      },
      {
        name: "Chiller Enable",
        objectType: BACNET_OBJECT_TYPE.BINARY_OUTPUT,
        objectInstance: 1,
        kind: "COMMAND",
        unit: "bool",
        writable: true,
        minValue: 0,
        maxValue: 1,
        initialValue: 1,
      },
      {
        name: "Chiller Status",
        objectType: BACNET_OBJECT_TYPE.BINARY_INPUT,
        objectInstance: 1,
        kind: "STATUS",
        unit: "bool",
        writable: false,
        initialValue: 1,
      },
    ],
  },
  zone("Zone Controller - Lobby", 301, BASE_PORT + 3, 23),
];

export const DEMO_BACNET_HOST = getBacnetHost();
export const GATEWAY_CLIENT_PORT = BASE_PORT + 9;
