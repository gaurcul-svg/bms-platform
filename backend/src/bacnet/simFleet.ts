import { SimulatedBacnetDevice, PhysicsStep } from "./simulatedDevice";
import { DEMO_BACNET_HOST, DEMO_FLEET } from "./demoFleet";

function drift(current: number, target: number, dtSeconds: number, ratePerSecond: number) {
  const step = ratePerSecond * dtSeconds;
  if (Math.abs(target - current) <= step) return target;
  return current + Math.sign(target - current) * step;
}

function noise(amplitude: number) {
  return (Math.random() - 0.5) * 2 * amplitude;
}

function ahuPhysics(ambientC: number): PhysicsStep {
  return (state, dt) => {
    const fanCmd = state.get("4:1") ?? 1;
    state.set("3:1", fanCmd); // fan status follows the command with no simulated lag
    const setpoint = state.get("1:1") ?? 16;
    const current = state.get("0:1") ?? ambientC;
    const target = fanCmd ? setpoint : ambientC;
    state.set("0:1", drift(current, target, dt, fanCmd ? 0.15 : 0.05) + noise(0.05));
  };
}

function chillerPhysics(): PhysicsStep {
  return (state, dt) => {
    const enabled = state.get("4:1") ?? 1;
    state.set("3:1", enabled);
    const setpoint = state.get("1:1") ?? 7;
    const current = state.get("0:1") ?? 9;
    const target = enabled ? setpoint : 18;
    state.set("0:1", drift(current, target, dt, enabled ? 0.1 : 0.03) + noise(0.08));
  };
}

function zonePhysics(): PhysicsStep {
  return (state, dt) => {
    const setpoint = state.get("2:1") ?? 22;
    const current = state.get("0:1") ?? 23;
    state.set("0:1", drift(current, setpoint, dt, 0.03) + noise(0.1));
  };
}

function physicsFor(equipmentType: string): PhysicsStep {
  if (equipmentType === "AHU") return ahuPhysics(26);
  if (equipmentType === "CHILLER") return chillerPhysics();
  return zonePhysics();
}

/**
 * Boots one simulated BACnet/IP server per demo device. In production this
 * module is simply not started, and Device.host/Device.port instead point at
 * the IP addresses of the building's real DDC panels on the BACnet/IP
 * network (or a BACnet/IP<->MS/TP router for field-bus controllers).
 */
export function startSimulatedFleet(): SimulatedBacnetDevice[] {
  return DEMO_FLEET.map((spec) => {
    const points = spec.points.map((p) => ({
      objectType: p.objectType,
      objectInstance: p.objectInstance,
      name: p.name,
      initialValue: p.initialValue,
      writable: p.writable,
    }));
    return new SimulatedBacnetDevice(
      spec.bacnetDeviceId,
      DEMO_BACNET_HOST,
      spec.port,
      points,
      physicsFor(spec.equipmentType),
    );
  });
}
