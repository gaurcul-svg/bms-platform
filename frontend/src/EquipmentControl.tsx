import { useEffect, useMemo, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { useAuth } from "./AuthContext";
import { api, API_BASE } from "./api";
import { Gauge, StatusLed } from "./Gauge";
import { EquipmentIcon } from "./EquipmentIcon";
import { Sparkline, TrendChart } from "./Sparkline";
import { Building3D } from "./Building3D";

type HistorySample = { value: number; recordedAt: string };

type Point = {
  id: string;
  name: string;
  kind: "SENSOR" | "SETPOINT" | "COMMAND" | "STATUS";
  unit: string;
  writable: boolean;
  minValue: number | null;
  maxValue: number | null;
  presentValue: number | null;
  zone?: { tenant: { id: string; name: string } } | null;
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
  raisedAt?: string;
  point?: { name: string; device?: { name: string; floorId?: string | null } };
};

function fieldLabel(point: Point, tenantName: string) {
  return point.name.startsWith(tenantName) ? point.name.slice(tenantName.length).trim() : point.name;
}

function isBoolean(point: Point) {
  return point.unit === "bool";
}

function formatValue(point: Point) {
  if (point.presentValue === null || point.presentValue === undefined) return "\u2014";
  if (isBoolean(point)) return point.presentValue >= 0.5 ? "ON" : "OFF";
  const unit = point.unit === "degC" ? "\u00b0C" : point.unit === "percent" ? "%" : ` ${point.unit}`;
  return `${point.presentValue.toFixed(1)}${unit}`;
}

function PointControl({
  point,
  canControl,
  pending,
  draft,
  onDraft,
  onSetpoint,
  onToggle,
}: {
  point: Point;
  canControl: boolean;
  pending: boolean;
  draft: string | undefined;
  onDraft: (v: string) => void;
  onSetpoint: () => void;
  onToggle: () => void;
}) {
  if (canControl && point.writable && point.kind === "SETPOINT") {
    return (
      <span className="setpoint-control">
        <input
          type="number"
          step="0.5"
          min={point.minValue ?? undefined}
          max={point.maxValue ?? undefined}
          placeholder={point.presentValue?.toFixed(1)}
          value={draft ?? ""}
          onChange={(e) => onDraft(e.target.value)}
        />
        <button disabled={pending} onClick={onSetpoint}>
          Set
        </button>
      </span>
    );
  }
  if (canControl && point.writable && point.kind === "COMMAND") {
    const on = (point.presentValue ?? 0) >= 0.5;
    return (
      <button
        className={`toggle-switch ${on ? "on" : "off"}`}
        disabled={pending}
        onClick={onToggle}
        aria-pressed={on}
        title={on ? "Turn off" : "Turn on"}
      >
        <span className="toggle-knob" />
      </button>
    );
  }
  return null;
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
  const [sparklines, setSparklines] = useState<Record<string, HistorySample[]>>({});
  const [trendPoint, setTrendPoint] = useState<Point | null>(null);
  const [trendSamples, setTrendSamples] = useState<HistorySample[] | null>(null);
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

  useEffect(() => {
    const ids = devices
      .flatMap((d) => d.points)
      .filter((p) => !p.zone && p.unit !== "bool")
      .map((p) => p.id);
    if (ids.length === 0) {
      setSparklines({});
      return;
    }
    api
      .pointHistoryBulk(token, ids, 40)
      .then(setSparklines)
      .catch(() => {});
  }, [token, devices.map((d) => d.id).join(",")]);

  function openTrend(point: Point) {
    setTrendPoint(point);
    setTrendSamples(null);
    api
      .pointHistory(token, point.id, 300)
      .then(setTrendSamples)
      .catch((err: any) => setError(err.message));
  }

  const activeAlarms = useMemo(() => alarms.filter((a) => a.active && !a.acknowledged), [alarms]);
  const acknowledgedAlarms = useMemo(() => alarms.filter((a) => a.active && a.acknowledged), [alarms]);

  const currentFloor = floors.find((f) => f.id === selectedFloorId);

  const alarmCountByFloorId = useMemo(() => {
    const map: Record<string, number> = {};
    let plant = 0;
    for (const a of activeAlarms) {
      const floorId = a.point?.device?.floorId;
      if (floorId) map[floorId] = (map[floorId] ?? 0) + 1;
      else plant += 1;
    }
    return { map, plant };
  }, [activeAlarms]);

  const building3dFloors = floors.map((f) => ({
    id: f.id,
    name: f.name,
    alarmCount: alarmCountByFloorId.map[f.id] ?? 0,
    tenantCount: f.tenants.length,
  }));

  const onlineCount = devices.filter((d) => d.status === "ONLINE").length;
  const totalPoints = devices.reduce((sum, d) => sum + d.points.length, 0);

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
    <section className="bms-console">
      <div className="console-header">
        <h2>Equipment control &mdash; live BACnet/IP</h2>
        <div className="console-stats">
          <div className="stat-tile">
            <span className="stat-value">
              {onlineCount}/{devices.length}
            </span>
            <span className="stat-label">Devices online</span>
          </div>
          <div className="stat-tile">
            <span className="stat-value">{totalPoints}</span>
            <span className="stat-label">Points polled</span>
          </div>
          <div className={`stat-tile ${activeAlarms.length > 0 ? "stat-alert" : ""}`}>
            <span className="stat-value">{activeAlarms.length}</span>
            <span className="stat-label">Active alarms</span>
          </div>
        </div>
      </div>

      {error && <p className="error">{error}</p>}

      {(activeAlarms.length > 0 || acknowledgedAlarms.length > 0) && (
        <table className="alarm-console">
          <thead>
            <tr>
              <th>Sev</th>
              <th>Source</th>
              <th>Message</th>
              <th>State</th>
              {canControl && <th></th>}
            </tr>
          </thead>
          <tbody>
            {[...activeAlarms, ...acknowledgedAlarms].map((a) => (
              <tr key={a.id} className={a.acknowledged ? "alarm-ack" : `alarm-${a.severity.toLowerCase()}`}>
                <td>
                  <span className={`sev-chip sev-${a.severity.toLowerCase()}`}>{a.severity}</span>
                </td>
                <td className="mono">
                  {a.point?.device?.name ?? ""}
                  {a.point?.name ? ` / ${a.point.name}` : ""}
                </td>
                <td>{a.message}</td>
                <td>{a.acknowledged ? "Acknowledged" : "Unacknowledged"}</td>
                {canControl && (
                  <td>{!a.acknowledged && <button onClick={() => acknowledge(a.id)}>Ack</button>}</td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <Building3D
        floors={building3dFloors}
        selectedFloorId={selectedFloorId}
        onSelect={(id) => setSelectedFloorId(id)}
        plantAlarmCount={alarmCountByFloorId.plant}
      />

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
        {devices.map((device) => {
          const headlinePoints = device.points.filter((p) => !p.zone);
          const zonedPoints = device.points.filter((p) => p.zone);
          const tenantGroups = new Map<string, Point[]>();
          for (const p of zonedPoints) {
            const key = p.zone!.tenant.name;
            if (!tenantGroups.has(key)) tenantGroups.set(key, []);
            tenantGroups.get(key)!.push(p);
          }

          return (
            <div key={device.id} className={tenantGroups.size > 0 ? "device-card device-card-wide" : "device-card"}>
              <div className="device-card-header">
                <span className="device-icon">
                  <EquipmentIcon type={device.equipmentType} />
                </span>
                <strong>{device.name}</strong>
                <StatusLed status={device.status} />
                <span className={`status-pill status-${device.status.toLowerCase()}`}>{device.status}</span>
              </div>

              {headlinePoints.length > 0 && (
                <div className="gauge-strip">
                  {headlinePoints.map((point) =>
                    isBoolean(point) ? (
                      <div key={point.id} className="digital-readout">
                        <span className={`digital-led ${(point.presentValue ?? 0) >= 0.5 ? "on" : "off"}`} />
                        <div>
                          <div className="digital-name">{point.name}</div>
                          <div className="digital-value">{formatValue(point)}</div>
                        </div>
                        <PointControl
                          point={point}
                          canControl={canControl}
                          pending={pending === point.id}
                          draft={drafts[point.id]}
                          onDraft={(v) => setDrafts((d) => ({ ...d, [point.id]: v }))}
                          onSetpoint={() => applySetpoint(point)}
                          onToggle={() => toggleCommand(point)}
                        />
                      </div>
                    ) : (
                      <div key={point.id} className="gauge-with-control">
                        <Gauge
                          value={point.presentValue}
                          min={point.minValue ?? 0}
                          max={point.maxValue ?? 100}
                          label={point.name}
                          unit={point.unit === "degC" ? "\u00b0C" : point.unit === "percent" ? "%" : point.unit}
                        />
                        <button className="sparkline-button" onClick={() => openTrend(point)} title="View 10-day trend">
                          <Sparkline samples={sparklines[point.id] ?? []} />
                        </button>
                        <PointControl
                          point={point}
                          canControl={canControl}
                          pending={pending === point.id}
                          draft={drafts[point.id]}
                          onDraft={(v) => setDrafts((d) => ({ ...d, [point.id]: v }))}
                          onSetpoint={() => applySetpoint(point)}
                          onToggle={() => toggleCommand(point)}
                        />
                      </div>
                    ),
                  )}
                </div>
              )}

              {tenantGroups.size > 0 && (
                <div className="tenant-table-wrap">
                <table className="tenant-point-table">
                  <thead>
                    <tr>
                      <th>Company</th>
                      {Array.from(tenantGroups.entries())[0][1].map((p) => (
                        <th key={p.id.slice(0, 6) + p.name}>{fieldLabel(p, Array.from(tenantGroups.keys())[0])}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {Array.from(tenantGroups.entries()).map(([tenantName, points]) => (
                      <tr key={tenantName}>
                        <td className="tenant-name">{tenantName}</td>
                        {points.map((point) => (
                          <td key={point.id}>
                            <div className="dense-cell">
                              {isBoolean(point) ? (
                                <span className="mono">{formatValue(point)}</span>
                              ) : (
                                <button className="mono value-link" onClick={() => openTrend(point)} title="View 10-day trend">
                                  {formatValue(point)}
                                </button>
                              )}
                              <PointControl
                                point={point}
                                canControl={canControl}
                                pending={pending === point.id}
                                draft={drafts[point.id]}
                                onDraft={(v) => setDrafts((d) => ({ ...d, [point.id]: v }))}
                                onSetpoint={() => applySetpoint(point)}
                                onToggle={() => toggleCommand(point)}
                              />
                            </div>
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              )}
            </div>
          );
        })}
        {devices.length === 0 && <p className="text-dim">No equipment for this selection.</p>}
      </div>

      {trendPoint && (
        <div className="trend-modal-backdrop" onClick={() => setTrendPoint(null)}>
          <div className="trend-modal" onClick={(e) => e.stopPropagation()}>
            <div className="trend-modal-header">
              <strong>{trendPoint.name}</strong>
              <button onClick={() => setTrendPoint(null)}>Close</button>
            </div>
            {trendSamples === null ? (
              <p className="text-dim">Loading 10-day trend&hellip;</p>
            ) : (
              <TrendChart
                samples={trendSamples}
                unit={trendPoint.unit === "degC" ? "\u00b0C" : trendPoint.unit === "percent" ? "%" : ` ${trendPoint.unit}`}
              />
            )}
          </div>
        </div>
      )}
    </section>
  );
}
