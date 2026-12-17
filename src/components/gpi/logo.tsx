/** GPI wordmark with the cyan arrow inside the G. Redrawn from the PNG logo; swap for the vector source when it arrives. */
export function GpiMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 870 420" role="img" aria-label="GPI" className={className}>
      <path
        fill="#fff"
        fillRule="evenodd"
        d="M350,60 A205,205 0 1 0 235,408 L235,324 A123,123 0 1 1 292,118 Z M417,7 H530 A142,142 0 0 1 530,291 H497 V420 H417 Z M497,78 V220 H527 A71,71 0 0 0 527,78 Z M784,7 H864 V420 H784 Z"
      />
      <path fill="#00F2FF" d="M155,272 L232,190 H374 V325 L289,410 V272 Z" />
    </svg>
  );
}

/** Positions of the faint chevrons: a fixed pseudo-random sequence per seed, so server and client match. */
function patternItems(seed: number) {
  let r = seed * 7 + 3;
  const rnd = () => (r = (r * 9301 + 49297) % 233280) / 233280;
  return Array.from({ length: 9 }, () => {
    const x = rnd() * 100, y = rnd() * 100, z = 14 + rnd() * 40, o = 0.06 + rnd() * 0.16;
    return { x, y, s: z / 40, o };
  });
}

/** Faint chevron arrows scattered over a gradient band. */
export function ChevronPattern({ seed }: { seed: number }) {
  const items = patternItems(seed);
  return (
    <svg className="pat" aria-hidden viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice">
      {items.map((g, i) => (
        <g key={i} transform={`translate(${g.x.toFixed(1)} ${g.y.toFixed(1)}) scale(${g.s.toFixed(2)})`} opacity={g.o.toFixed(2)}>
          <path d="M0 8 8 0h10v10l-8 8V8Z" fill="#fff" />
          <path d="M-30 40 0 10" stroke="#fff" strokeWidth=".3" />
        </g>
      ))}
    </svg>
  );
}

export function Chevron({ size = 28, color = "#0069FF" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden>
      <path d="M4 16 11 9h13v13l-7 7V16Z" fill={color} />
    </svg>
  );
}
