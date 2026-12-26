type FloorInfo = { id: string; name: string; alarmCount: number; tenantCount: number };

export function Building3D({
  floors,
  selectedFloorId,
  onSelect,
  plantAlarmCount,
}: {
  floors: FloorInfo[];
  selectedFloorId: string | "PLANT" | null;
  onSelect: (id: string | "PLANT") => void;
  plantAlarmCount: number;
}) {
  const ordered = [...floors].reverse(); // top floor rendered first (visually on top)

  return (
    <div className="building3d-scene">
      <div className="building3d-stack">
        <button
          className={`building3d-slab building3d-plant ${selectedFloorId === "PLANT" ? "selected" : ""} ${plantAlarmCount > 0 ? "alarm" : ""}`}
          onClick={() => onSelect("PLANT")}
          style={{ ["--depth" as any]: ordered.length }}
          title="Central Plant"
        >
          <span className="building3d-label">Plant</span>
          {plantAlarmCount > 0 && <span className="building3d-badge">{plantAlarmCount}</span>}
        </button>
        {ordered.map((floor, i) => (
          <button
            key={floor.id}
            className={`building3d-slab ${selectedFloorId === floor.id ? "selected" : ""} ${floor.alarmCount > 0 ? "alarm" : ""}`}
            onClick={() => onSelect(floor.id)}
            style={{ ["--depth" as any]: ordered.length - 1 - i }}
            title={`${floor.name} \u2014 ${floor.tenantCount} companies`}
          >
            <span className="building3d-label">{floor.name.replace("Floor ", "F")}</span>
            {floor.alarmCount > 0 && <span className="building3d-badge">{floor.alarmCount}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}
