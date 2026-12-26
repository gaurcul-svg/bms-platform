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
  points: Point[];
};

type Alarm = {
  id: string;
  pointId: string;
  type: string;
  severity: string;
  message: string;
  active: boolean;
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

  const [devices, setDevices] = useState<Device[]>([]);
  const [alarms, setAlarms] = useState<Alarm[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    if (!buildingId) return;
    Promise.all([api.devices(token, buildingId), api.alarms(token, buildingId)])
      .then(([d, a]) => {
        setDevices(d);
        setAlarms(a);
      })
      .catch((err) => setError(err.message));
  }, [token, buildingId]);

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

  const activeAlarms = useMemo(() => alarms.filter((a) => a.active), [alarms]);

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
            <div key={a.id}>⚠ {a.message}</div>
          ))}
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
      </div>
    </section>
  );
}
