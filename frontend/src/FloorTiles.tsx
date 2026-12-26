type FloorInfo = { id: string; name: string; alarmCount: number; tenantCount: number };

export function FloorTiles({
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
  return (
    <div className="floor-tile-grid">
      <button
        className={`floor-tile floor-tile-plant ${selectedFloorId === "PLANT" ? "selected" : ""} ${plantAlarmCount > 0 ? "alarm" : ""}`}
        onClick={() => onSelect("PLANT")}
        title="Central Plant"
      >
        <span className="floor-tile-name">Plant</span>
        {plantAlarmCount > 0 && <span className="floor-tile-badge">{plantAlarmCount}</span>}
      </button>
      {floors.map((floor) => (
        <button
          key={floor.id}
          className={`floor-tile ${selectedFloorId === floor.id ? "selected" : ""} ${floor.alarmCount > 0 ? "alarm" : ""}`}
          onClick={() => onSelect(floor.id)}
          title={`${floor.name} \u2014 ${floor.tenantCount} companies`}
        >
          <span className="floor-tile-name">{floor.name.replace("Floor ", "F")}</span>
          <span className="floor-tile-sub">{floor.tenantCount} companies</span>
          {floor.alarmCount > 0 && <span className="floor-tile-badge">{floor.alarmCount}</span>}
        </button>
      ))}
    </div>
  );
}
