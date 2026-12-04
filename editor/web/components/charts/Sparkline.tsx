type Props = {
  data: number[];
  color?: string;
  height?: number;
  fill?: boolean;
  signed?: boolean;
  className?: string;
};

export default function Sparkline({
  data,
  color = "#171717",
  height = 28,
  fill = true,
  signed = false,
  className = "sparkline",
}: Props) {
  if (!data || data.length < 2) return null;

  const max = Math.max(...data);
  const min = Math.min(...data);
  const range = max - min || 1;
  const w = 100;
  const h = height;

  const pts = data.map((v, i) => {
    const x = (i / (data.length - 1)) * w;
    const y = h - ((v - min) / range) * (h - 2) - 1;
    return [x, y] as const;
  });

  const path = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
  const fillPath = `${path} L${w},${h} L0,${h} Z`;

  let zeroY: number | null = null;
  if (signed && min < 0 && max > 0) {
    zeroY = h - ((0 - min) / range) * (h - 2) - 1;
  }

  return (
    <svg
      className={className}
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      height={h}
      aria-hidden
    >
      {zeroY !== null && (
        <line
          x1="0"
          x2={w}
          y1={zeroY}
          y2={zeroY}
          stroke="var(--border-default)"
          strokeWidth="0.5"
          strokeDasharray="2 2"
          vectorEffect="non-scaling-stroke"
        />
      )}
      {fill && <path d={fillPath} fill={color} fillOpacity="0.07" />}
      <path
        d={path}
        fill="none"
        stroke={color}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
