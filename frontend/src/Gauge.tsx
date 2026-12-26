const SIZE = 84;
const STROKE = 7;
const RADIUS = (SIZE - STROKE) / 2;
const CIRC = 2 * Math.PI * RADIUS;
const SWEEP = 0.75; // fraction of circle used by the arc (270deg)

export function Gauge({
  value,
  min,
  max,
  label,
  unit,
  danger,
}: {
  value: number | null;
  min: number;
  max: number;
  label: string;
  unit: string;
  danger?: boolean;
}) {
  const clamped = value === null ? min : Math.min(max, Math.max(min, value));
  const frac = max > min ? (clamped - min) / (max - min) : 0;
  const arcLen = CIRC * SWEEP;
  const offset = arcLen * (1 - frac);
  const rotate = 135; // start angle so the gap sits at the bottom

  return (
    <div className="gauge">
      <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`}>
        <circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          fill="none"
          stroke="var(--border)"
          strokeWidth={STROKE}
          strokeDasharray={`${arcLen} ${CIRC}`}
          strokeLinecap="round"
          transform={`rotate(${rotate} ${SIZE / 2} ${SIZE / 2})`}
        />
        <circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          fill="none"
          stroke={danger ? "var(--danger)" : "var(--accent)"}
          strokeWidth={STROKE}
          strokeDasharray={`${arcLen} ${CIRC}`}
          strokeDashoffset={offset}
          strokeLinecap="round"
          transform={`rotate(${rotate} ${SIZE / 2} ${SIZE / 2})`}
          className="gauge-value"
        />
        <text x="50%" y="48%" textAnchor="middle" className="gauge-number">
          {value === null ? "—" : value.toFixed(1)}
        </text>
        <text x="50%" y="64%" textAnchor="middle" className="gauge-unit">
          {unit}
        </text>
      </svg>
      <div className="gauge-label">{label}</div>
    </div>
  );
}

export function StatusLed({ status }: { status: "ONLINE" | "OFFLINE" | "FAULT" }) {
  return <span className={`led led-${status.toLowerCase()}`} aria-label={status} />;
}
