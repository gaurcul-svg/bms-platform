import Bacnet from "node-bacnet";
import {
  BACNET_APPLICATION_TAG,
  BACNET_PROPERTY_ID,
  isBinaryObjectType,
  SimulatedPointDefinition,
} from "./types";

/**
 * A simulated DDC (Direct Digital Controller) panel speaking real BACnet/IP.
 *
 * This stands in for physical field hardware during development/demo: it
 * owns the "ground truth" present-value for each point and answers
 * readProperty/writeProperty exactly as a real AHU, chiller or zone
 * controller would over the wire. Our gateway (src/bacnet/gateway.ts) never
 * calls into this object directly — it only talks BACnet/IP to it, so
 * swapping this out for a real controller's IP address is a config change,
 * not a code change.
 */
export type PhysicsStep = (state: Map<string, number>, dtSeconds: number) => void;

export class SimulatedBacnetDevice {
  private client: any;
  private points = new Map<string, { objectType: number; objectInstance: number; writable: boolean }>();
  private values = new Map<string, number>();
  private physicsTimer?: ReturnType<typeof setInterval>;

  constructor(
    private readonly deviceId: number,
    private readonly host: string,
    private readonly port: number,
    points: SimulatedPointDefinition[],
    private readonly physicsStep?: PhysicsStep,
  ) {
    this.client = new Bacnet({ port: this.port, interface: this.host, apduTimeout: 6000 });

    for (const point of points) {
      const key = this.keyFor(point.objectType, point.objectInstance);
      this.points.set(key, {
        objectType: point.objectType,
        objectInstance: point.objectInstance,
        writable: point.writable,
      });
      this.values.set(key, point.initialValue);
    }

    this.client.on("whoIs", (msg: any) => {
      this.client.iAmResponse(msg.header.sender, this.deviceId, 0, 0);
    });

    this.client.on("readProperty", (msg: any) => {
      this.handleReadProperty(msg);
    });

    this.client.on("writeProperty", (msg: any) => {
      this.handleWriteProperty(msg);
    });

    this.client.on("error", (err: Error) => {
      console.error(`[bacnet-sim device ${this.deviceId}] transport error:`, err.message);
    });

    if (this.physicsStep) {
      this.physicsTimer = setInterval(() => this.physicsStep!(this.values, 2), 2000);
    }
  }

  private keyFor(objectType: number, objectInstance: number) {
    return `${objectType}:${objectInstance}`;
  }

  private handleReadProperty(msg: any) {
    const { objectId, property } = msg.payload;
    const key = this.keyFor(objectId.type, objectId.instance);
    const point = this.points.get(key);

    if (!point || property.id !== BACNET_PROPERTY_ID.PRESENT_VALUE) {
      this.client.errorResponse(msg.header.sender, msg.service, msg.invokeId, 1 /* object */, 31 /* unknownProperty */);
      return;
    }

    const value = this.values.get(key) ?? 0;
    const tag = isBinaryObjectType(objectId.type) ? BACNET_APPLICATION_TAG.ENUMERATED : BACNET_APPLICATION_TAG.REAL;
    this.client.readPropertyResponse(msg.header.sender, msg.invokeId, objectId, property, [
      { type: tag, value },
    ]);
  }

  private handleWriteProperty(msg: any) {
    const { objectId, value } = msg.payload;
    const key = this.keyFor(objectId.type, objectId.instance);
    const point = this.points.get(key);

    if (!point) {
      this.client.errorResponse(msg.header.sender, msg.service, msg.invokeId, 1, 31);
      return;
    }
    if (!point.writable) {
      this.client.errorResponse(msg.header.sender, msg.service, msg.invokeId, 2 /* property */, 3 /* writeAccessDenied */);
      return;
    }

    const written = value.value?.[0]?.value;
    if (typeof written !== "number") {
      this.client.errorResponse(msg.header.sender, msg.service, msg.invokeId, 2, 9 /* invalidDataType */);
      return;
    }

    this.values.set(key, written);
    this.client.simpleAckResponse(msg.header.sender, msg.service, msg.invokeId);
  }

  close() {
    if (this.physicsTimer) clearInterval(this.physicsTimer);
    this.client.close();
  }
}
