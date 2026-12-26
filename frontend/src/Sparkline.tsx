type HistorySample = { value: number; recordedAt: string };

function buildPath(samples: HistorySample[], width: number, height: number, pad: number) {
  if (samples.length < 2) return { line: "", area: "" };
  const values = samples.map((s) => s.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const innerW = width - pad * 2;
  const innerH = height - pad * 2;

  const points = samples.map((s, i) => {
    const x = pad + (i / (samples.length - 1)) * innerW;
    const y = pad + innerH - ((s.value - min) / range) * innerH;
    return [x, y];
  });

  const line = points.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const area = `${line} L${points[points.length - 1][0].toFixed(1)},${height - pad} L${points[0][0].toFixed(1)},${height - pad} Z`;
  return { line, area };
}

export function Sparkline({ samples, width = 100, height = 32 }: { samples: HistorySample[]; width?: number; height?: number }) {
  if (!samples || samples.length < 2) {
    return <div className="sparkline sparkline-empty" style={{ width, height }} />;
  }
  const { line, area } = buildPath(samples, width, height, 3);
  return (
    <svg className="sparkline" width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      <path d={area} fill="var(--accent-dim)" stroke="none" />
      <path d={line} fill="none" stroke="var(--accent)" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function TrendChart({
  samples,
  unit,
  width = 760,
  height = 280,
}: {
  samples: HistorySample[];
  unit: string;
  width?: number;
  height?: number;
}) {
  const pad = 36;
  if (!samples || samples.length < 2) {
    return <p className="text-dim">Not enough history yet to chart this point.</p>;
  }
  const values = samples.map((s) => s.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const { line, area } = buildPath(samples, width, height, pad);
  const first = new Date(samples[0].recordedAt);
  const last = new Date(samples[samples.length - 1].recordedAt);
  const gridLines = 4;

  return (
    <div>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        {Array.from({ length: gridLines + 1 }).map((_, i) => {
          const y = pad + (i / gridLines) * (height - pad * 2);
          const v = max - (i / gridLines) * (max - min);
          return (
            <g key={i}>
              <line x1={pad} x2={width - pad} y1={y} y2={y} stroke="var(--grid-line)" strokeWidth={1} />
              <text x={pad - 8} y={y + 4} textAnchor="end" className="chart-axis-label">
                {v.toFixed(1)}
              </text>
            </g>
          );
        })}
        <path d={area} fill="var(--accent-dim)" stroke="none" />
        <path d={line} fill="none" stroke="var(--accent)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <div className="chart-time-range">
        <span>{first.toLocaleString()}</span>
        <span>
          min {min.toFixed(1)}
          {unit} &middot; max {max.toFixed(1)}
          {unit}
        </span>
        <span>{last.toLocaleString()}</span>
      </div>
    </div>
  );
}
