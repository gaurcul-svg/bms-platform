import { SimulatedBacnetDevice, PhysicsStep } from "./simulatedDevice";
import { DEMO_BACNET_HOST, DEMO_FLEET, TENANTS_PER_FLOOR } from "./demoFleet";

function drift(current: number, target: number, dtSeconds: number, ratePerSecond: number) {
  const step = ratePerSecond * dtSeconds;
  if (Math.abs(target - current) <= step) return target;
  return current + Math.sign(target - current) * step;
}

function noise(amplitude: number) {
  return (Math.random() - 0.5) * 2 * amplitude;
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

const ambientC = 27;

function ahuVavPanelPhysics(): PhysicsStep {
  return (state, dt) => {
    const fanCmd = state.get("4:1") ?? 1;
    state.set("3:1", fanCmd);
    const ahuSetpoint = state.get("1:1") ?? 16;
    const supplyTemp = state.get("0:1") ?? ambientC;
    const supplyTarget = fanCmd ? ahuSetpoint : ambientC;
    const newSupplyTemp = drift(supplyTemp, supplyTarget, dt, fanCmd ? 0.15 : 0.05) + noise(0.05);
    state.set("0:1", newSupplyTemp);

    for (let t = 1; t <= TENANTS_PER_FLOOR; t++) {
      const zoneSetpoint = state.get(`2:${100 + t}`) ?? 22;
      const zoneTemp = state.get(`0:${100 + t}`) ?? 23;
      const target = fanCmd ? zoneSetpoint : ambientC;
      const nextZoneTemp = drift(zoneTemp, target, dt, 0.03) + noise(0.08);
      state.set(`0:${100 + t}`, nextZoneTemp);

      const error = zoneTemp - zoneSetpoint;
      state.set(`1:${200 + t}`, clamp(50 + error * 15, 5, 100));
    }
  };
}

function lightingPanelPhysics(): PhysicsStep {
  return (state) => {
    for (let t = 1; t <= TENANTS_PER_FLOOR; t++) {
      state.set(`3:${t}`, state.get(`4:${t}`) ?? 1);
    }
  };
}

function chillerPlantPhysics(): PhysicsStep {
  return (state, dt) => {
    const loads: number[] = [];
    for (let c = 1; c <= 2; c++) {
      const enabled = state.get(`4:${c}`) ?? 1;
      state.set(`3:${c}`, enabled);
      const setpoint = state.get(`1:${c}`) ?? 7;
      const current = state.get(`0:${c}`) ?? 9;
      const target = enabled ? setpoint : 18;
      const next = drift(current, target, dt, enabled ? 0.1 : 0.03) + noise(0.08);
      state.set(`0:${c}`, next);
      const load = enabled ? clamp(50 + Math.abs(next - setpoint) * 10 + noise(5), 0, 100) : 0;
      state.set(`2:${c}`, load);
      loads.push(load);
    }
    state.set("0:10", (state.get("0:10") ?? 29) + noise(0.1));
    state.set("3:10", state.get("4:10") ?? 1);
    state.set("2:20", loads.reduce((a, b) => a + b, 0) / loads.length);
  };
}

function physicsFor(equipmentType: string): PhysicsStep {
  if (equipmentType === "AHU_VAV_PANEL") return ahuVavPanelPhysics();
  if (equipmentType === "LIGHTING_PANEL") return lightingPanelPhysics();
  return chillerPlantPhysics();
}

/**
 * Boots one simulated BACnet/IP server per demo device (floor AHU/VAV
 * panels, floor lighting panels, and the central chiller plant). In
 * production this module is simply not started, and Device.host/Device.port
 * instead point at the IP addresses of the building's real DDC panels on
 * the BACnet/IP network (or a BACnet/IP<->MS/TP router for field-bus
 * controllers).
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
