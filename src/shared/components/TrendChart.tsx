interface ChartSeries {
  label: string;
  colorVar: string;
  values: number[];
}

interface TrendChartProps {
  ariaLabel: string;
  labels: string[];
  series: ChartSeries[];
  minValue?: number;
  maxValue?: number;
  unit?: string;
}

export function TrendChart({
  ariaLabel,
  labels,
  series,
  minValue,
  maxValue,
  unit = '',
}: TrendChartProps) {
  const allValues = series.flatMap((s) => s.values);
  if (labels.length === 0 || allValues.length === 0) return null;

  const rawMin = minValue ?? Math.min(...allValues);
  const rawMax = maxValue ?? Math.max(...allValues);
  const padding = rawMax === rawMin ? 1 : (rawMax - rawMin) * 0.1;
  const yMin = minValue ?? Math.floor((rawMin - padding) * 10) / 10;
  const yMax = maxValue ?? Math.ceil((rawMax + padding) * 10) / 10;
  const yRange = yMax - yMin || 1;

  const width = 320;
  const height = 132;
  const padLeft = 34;
  const padRight = 14;
  const padTop = 12;
  const padBottom = 24;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const getX = (index: number) =>
    labels.length === 1
      ? padLeft + plotW / 2
      : padLeft + (index / (labels.length - 1)) * plotW;

  const getY = (value: number) =>
    padTop + plotH - ((value - yMin) / yRange) * plotH;

  const yTicks = [yMin, (yMin + yMax) / 2, yMax];
  const labelIndices =
    labels.length <= 4
      ? labels.map((_, idx) => idx)
      : [0, Math.floor((labels.length - 1) / 2), labels.length - 1];

  return (
    <div className="mt-3 space-y-2">
      <svg
        role="img"
        aria-label={ariaLabel}
        viewBox={`0 0 ${width} ${height}`}
        className="h-36 w-full overflow-visible"
      >
        {yTicks.map((tick, idx) => {
          const y = getY(tick);
          return (
            <g key={idx}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={y}
                y2={y}
                stroke="var(--ms-outline-variant)"
                strokeOpacity={0.45}
                strokeDasharray="2 3"
              />
              <text
                x={padLeft - 6}
                y={y + 3}
                textAnchor="end"
                fontSize="9"
                fill="var(--ms-on-surface-variant)"
                className="font-tabular"
              >
                {Number.isInteger(tick) ? tick : tick.toFixed(1)}
              </text>
            </g>
          );
        })}

        {series.map((s) => {
          const points = s.values.map((v, i) => ({ x: getX(i), y: getY(v), v }));
          const pathD = points
            .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
            .join(' ');

          return (
            <g key={s.label}>
              {points.length > 1 && (
                <path
                  d={pathD}
                  fill="none"
                  stroke={`var(${s.colorVar})`}
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
              {points.map((p, i) => (
                <circle
                  key={i}
                  cx={p.x}
                  cy={p.y}
                  r="3.2"
                  fill={`var(${s.colorVar})`}
                >
                  <title>{`${s.label}: ${p.v}${unit} (${labels[i]})`}</title>
                </circle>
              ))}
            </g>
          );
        })}

        {labelIndices.map((idx) => (
          <text
            key={idx}
            x={getX(idx)}
            y={height - 6}
            textAnchor={
              idx === 0
                ? 'start'
                : idx === labels.length - 1
                  ? 'end'
                  : 'middle'
            }
            fontSize="9"
            fill="var(--ms-on-surface-variant)"
            className="font-tabular"
          >
            {labels[idx]}
          </text>
        ))}
      </svg>

      {series.length > 1 && (
        <div className="flex flex-wrap gap-3 text-[11px] text-on-surface-variant">
          {series.map((s) => (
            <span key={s.label} className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: `var(${s.colorVar})` }}
              />
              <span>{s.label}</span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
