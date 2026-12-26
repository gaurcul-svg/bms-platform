import { useEffect, useMemo, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { useAuth } from "./AuthContext";
import { api, API_BASE } from "./api";

type Point = {
  id: string;
  name: string;
  kind: "SENSOR" | "SETPOINT" | "COMMAND" | "STATUS";
  unit: string;
  writable: boolean;
  minValue: number | null;
  maxValue: number | null;
  presentValue: number | null;
};

type Device = {
  id: string;
  name: string;
  equipmentType: string;
  status: "ONLINE" | "OFFLINE" | "FAULT";
  floorId: string | null;
  points: Point[];
};

type Tenant = { id: string; name: string; suite: string | null };
type Floor = { id: string; name: string; tenants: Tenant[] };

type Alarm = {
  id: string;
  pointId: string;
  type: string;
  severity: string;
  message: string;
  active: boolean;
  acknowledged: boolean;
  point?: { name: string; device?: { name: string } };
};

function formatValue(point: Point) {
  if (point.presentValue === null || point.presentValue === undefined) return "—";
  if (point.unit === "bool") return point.presentValue >= 0.5 ? "ON" : "OFF";
  return `${point.presentValue.toFixed(1)} ${point.unit === "degC" ? "\u00b0C" : point.unit}`;
}

export function EquipmentControl({ buildingId }: { buildingId: string }) {
  const { session } = useAuth();
  const token = session!.token;
  const canControl = session!.user.role === "ADMIN" || session!.user.role === "STAFF";

  const [floors, setFloors] = useState<Floor[]>([]);
  const [selectedFloorId, setSelectedFloorId] = useState<string | "PLANT" | null>(null);
  const [selectedTenantId, setSelectedTenantId] = useState<string>("");
  const [devices, setDevices] = useState<Device[]>([]);
  const [alarms, setAlarms] = useState<Alarm[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    if (!buildingId) return;
    api.floors(token, buildingId).then(setFloors).catch((err) => setError(err.message));
    api.alarms(token, buildingId).then(setAlarms).catch((err) => setError(err.message));
  }, [token, buildingId]);

  useEffect(() => {
    if (floors.length > 0 && selectedFloorId === null) {
      setSelectedFloorId(floors[0].id);
    }
  }, [floors, selectedFloorId]);

  useEffect(() => {
    if (!buildingId || !selectedFloorId) return;
    setSelectedTenantId("");
    const floorId = selectedFloorId === "PLANT" ? undefined : selectedFloorId;
    api
      .devices(token, buildingId, floorId)
      .then((d) => setDevices(selectedFloorId === "PLANT" ? d.filter((x) => x.floorId === null) : d))
      .catch((err) => setError(err.message));
  }, [token, buildingId, selectedFloorId]);

  useEffect(() => {
    if (!buildingId || !selectedFloorId || selectedFloorId === "PLANT") return;
    api
      .devices(token, buildingId, selectedFloorId, selectedTenantId || undefined)
      .then(setDevices)
      .catch((err) => setError(err.message));
  }, [token, buildingId, selectedTenantId]);

  useEffect(() => {
    if (!buildingId) return;
    const socket = io(API_BASE, { auth: { token } });
    socketRef.current = socket;
    socket.emit("subscribe", buildingId);

    socket.on("point:update", (event: { pointId: string; presentValue: number }) => {
      setDevices((prev) =>
        prev.map((device) => ({
          ...device,
          points: device.points.map((p) => (p.id === event.pointId ? { ...p, presentValue: event.presentValue } : p)),
        })),
      );
    });

    socket.on("alarm:update", (event: Alarm) => {
      setAlarms((prev) => {
        const withoutThis = prev.filter((a) => a.id !== event.id);
        return event.active ? [event, ...withoutThis] : withoutThis;
      });
    });

    return () => {
      socket.disconnect();
    };
  }, [token, buildingId]);

  const activeAlarms = useMemo(() => alarms.filter((a) => a.active && !a.acknowledged), [alarms]);
  const acknowledgedAlarms = useMemo(() => alarms.filter((a) => a.active && a.acknowledged), [alarms]);

  const currentFloor = floors.find((f) => f.id === selectedFloorId);

  async function acknowledge(alarmId: string) {
    try {
      await api.acknowledgeAlarm(token, alarmId);
      setAlarms((prev) => prev.map((a) => (a.id === alarmId ? { ...a, acknowledged: true } : a)));
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function applySetpoint(point: Point) {
    const raw = drafts[point.id];
    const value = raw !== undefined ? Number(raw) : point.presentValue ?? 0;
    if (Number.isNaN(value)) return;
    setPending(point.id);
    setError(null);
    try {
      const result = await api.sendPointCommand(token, point.id, value);
      if (result.status === "REJECTED") {
        setError(`${point.name}: ${result.reason}`);
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setPending(null);
    }
  }

  async function toggleCommand(point: Point) {
    const next = (point.presentValue ?? 0) >= 0.5 ? 0 : 1;
    setPending(point.id);
    setError(null);
    try {
      const result = await api.sendPointCommand(token, point.id, next);
      if (result.status === "REJECTED") {
        setError(`${point.name}: ${result.reason}`);
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setPending(null);
    }
  }

  return (
    <section>
      <h2>Equipment control (live BACnet/IP)</h2>
      {error && <p className="error">{error}</p>}

      {activeAlarms.length > 0 && (
        <div className="alarm-banner">
          {activeAlarms.map((a) => (
            <div key={a.id} className="alarm-row">
              <span>
                ⚠ [{a.severity}] {a.point?.device?.name ? `${a.point.device.name} — ` : ""}
                {a.point?.name ? `${a.point.name}: ` : ""}
                {a.message}
              </span>
              {canControl && <button onClick={() => acknowledge(a.id)}>Acknowledge</button>}
            </div>
          ))}
        </div>
      )}
      {acknowledgedAlarms.length > 0 && (
        <p className="text-dim">{acknowledgedAlarms.length} alarm(s) acknowledged, still active.</p>
      )}

      <div className="floor-tabs">
        {floors.map((f) => (
          <button
            key={f.id}
            className={selectedFloorId === f.id ? "floor-tab active" : "floor-tab"}
            onClick={() => setSelectedFloorId(f.id)}
          >
            {f.name}
          </button>
        ))}
        <button
          className={selectedFloorId === "PLANT" ? "floor-tab active" : "floor-tab"}
          onClick={() => setSelectedFloorId("PLANT")}
        >
          Central Plant
        </button>
      </div>

      {currentFloor && (
        <div className="tenant-filter">
          <label>
            Company:{" "}
            <select value={selectedTenantId} onChange={(e) => setSelectedTenantId(e.target.value)}>
              <option value="">All companies on this floor</option>
              {currentFloor.tenants.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} {t.suite ? `(${t.suite})` : ""}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      <div className="device-grid">
        {devices.map((device) => (
          <div key={device.id} className="device-card">
            <div className="device-card-header">
              <strong>{device.name}</strong>
              <span className={`status-pill status-${device.status.toLowerCase()}`}>{device.status}</span>
            </div>
            <table>
              <tbody>
                {device.points.map((point) => (
                  <tr key={point.id}>
                    <td>{point.name}</td>
                    <td>{formatValue(point)}</td>
                    <td>
                      {canControl && point.writable && point.kind === "SETPOINT" && (
                        <span className="setpoint-control">
                          <input
                            type="number"
                            step="0.5"
                            min={point.minValue ?? undefined}
                            max={point.maxValue ?? undefined}
                            placeholder={point.presentValue?.toFixed(1)}
                            value={drafts[point.id] ?? ""}
                            onChange={(e) => setDrafts((d) => ({ ...d, [point.id]: e.target.value }))}
                          />
                          <button disabled={pending === point.id} onClick={() => applySetpoint(point)}>
                            Set
                          </button>
                        </span>
                      )}
                      {canControl && point.writable && point.kind === "COMMAND" && (
                        <button disabled={pending === point.id} onClick={() => toggleCommand(point)}>
                          {(point.presentValue ?? 0) >= 0.5 ? "Turn off" : "Turn on"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
        {devices.length === 0 && <p className="text-dim">No equipment for this selection.</p>}
      </div>
    </section>
  );
}
