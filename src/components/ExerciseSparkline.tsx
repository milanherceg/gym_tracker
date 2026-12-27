'use client';

interface ExerciseSparklineProps {
  values: number[];
  className?: string;
}

export function ExerciseSparkline({ values, className }: ExerciseSparklineProps) {
  const width = 56;
  const height = 22;
  const padX = 4;
  const padY = 4;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;

  if (!values || values.length === 0) {
    return (
      <svg
        viewBox={`0 0 ${width} ${height}`}
        width={width}
        height={height}
        aria-hidden="true"
        className={className}
      >
        <line
          x1={padX}
          y1={height / 2}
          x2={width - padX}
          y2={height / 2}
          stroke="rgba(255,255,255,0.14)"
          strokeDasharray="2 3"
          strokeWidth="1"
        />
      </svg>
    );
  }

  if (values.length === 1) {
    return (
      <svg
        viewBox={`0 0 ${width} ${height}`}
        width={width}
        height={height}
        aria-hidden="true"
        className={className}
      >
        <line
          x1={padX}
          y1={height / 2}
          x2={width - padX}
          y2={height / 2}
          stroke="rgba(255,255,255,0.12)"
          strokeDasharray="2 3"
          strokeWidth="1"
        />
        <circle cx={width / 2} cy={height / 2} r={2.5} fill="#D4FF00" />
      </svg>
    );
  }

  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const span = maxVal - minVal;

  const pts = values.map((val, idx) => {
    const x = padX + (idx / (values.length - 1)) * plotW;
    const y =
      span === 0
        ? height / 2
        : padY + plotH - ((val - minVal) / span) * plotH;
    return { x, y };
  });

  const polyline = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const last = pts[pts.length - 1];

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      aria-hidden="true"
      className={className}
    >
      <polyline
        points={polyline}
        fill="none"
        stroke="#D4FF00"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        cx={last.x}
        cy={last.y}
        r={2.4}
        fill="#D4FF00"
        stroke="#000000"
        strokeWidth="1"
      />
    </svg>
  );
}
