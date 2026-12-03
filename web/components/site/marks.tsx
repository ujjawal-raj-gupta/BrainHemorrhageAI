import { RESEARCH_DISCLAIMER } from "@/lib/constants";

export function Emblem({ small = false }: { small?: boolean }) {
  const size = small ? 105 : 140;
  return (
    <svg className="bp-emblem" width={size} height={size} viewBox="0 0 140 140" aria-hidden style={small ? { width: 105, height: 105, marginBottom: 8 } : undefined}>
      <path d="M70 18 L78 62 L122 70 L78 78 L70 122 L62 78 L18 70 L62 62 Z" fill="none" stroke="#344B60" strokeWidth="1.4" />
      <circle cx="70" cy="70" r="6" fill="#3D5A73" />
    </svg>
  );
}

export function Atmosphere() {
  return (
    <div className="bp-atmos" aria-hidden>
      <span className="warm-a" />
      <span className="warm-b" />
      <span className="cool" />
      <span className="shade" />
      <span className="grain" />
    </div>
  );
}

export function Isometric() {
  return (
    <svg viewBox="0 0 640 360" width="100%" height="auto" role="img" aria-label="Exploded stack of a scan, a model, and a mask">
      <g fill="none" stroke="#344B60" strokeWidth="1">
        <path d="M80 250 L240 180 L400 250 L240 320 Z" />
        <path d="M80 250 L80 280 L240 350 L240 320" />
        <path d="M400 250 L400 280 L240 350" />
        <path d="M120 150 L280 80 L440 150 L280 220 Z" />
        <path d="M120 150 L120 176 L280 246 L280 220" />
        <path d="M440 150 L440 176 L280 246" />
        <path d="M160 70 L320 8 L480 70 L320 132 Z" fill="#C17C5A" stroke="#344B60" />
        <path d="M160 70 L160 92 L320 154 L320 132" stroke="#536F88" />
        <path d="M480 70 L480 92 L320 154" stroke="#536F88" />
        <path d="M240 250 L280 220" strokeDasharray="3 4" />
        <path d="M280 150 L320 132" strokeDasharray="3 4" />
      </g>
      <g fill="#536F88" fontFamily="IBM Plex Mono, monospace" fontSize="11">
        <text x="48" y="300">SCAN</text>
        <text x="88" y="120">MODEL</text>
        <text x="490" y="64">MASK</text>
      </g>
    </svg>
  );
}

export function DiceChart() {
  const points = [
    { name: "MONAI", value: 0.257, rust: false },
    { name: "SSL", value: 0.402, rust: false },
    { name: "nnU-Net", value: 0.455, rust: false },
    { name: "Ensemble", value: 0.489, rust: true },
  ];
  const max = 0.6;
  return (
    <svg viewBox="0 0 716 280" width="100%" height="auto" role="img" aria-label="Macro Dice. Ensemble is the terracotta bar at 0.489.">
      {[0, 1, 2, 3].map((row) => (
        <line key={row} x1="40" x2="680" y1={40 + row * 50} y2={40 + row * 50} stroke="#D5DEE4" strokeWidth="1" />
      ))}
      <line x1="40" x2="680" y1="230" y2="230" stroke="#344B60" strokeWidth="1" />
      {points.map((point, index) => {
        const height = (point.value / max) * 180;
        const x = 90 + index * 140;
        return (
          <g key={point.name}>
            <rect x={x} y={230 - height} width="36" height={height} fill={point.rust ? "#C17C5A" : "#3D5A73"} stroke="#344B60" strokeWidth="1" />
            <text x={x + 18} y="252" textAnchor="middle" fill="#536F88" fontFamily="IBM Plex Mono, monospace" fontSize="11">
              {point.name.toUpperCase()}
            </text>
            <text x={x + 18} y={222 - height} textAnchor="middle" fill="#344B60" fontFamily="IBM Plex Mono, monospace" fontSize="11">
              {point.value.toFixed(3)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function RailIcon({ name }: { name: string }) {
  const common = { className: "mark", viewBox: "0 0 22 16", fill: "none", stroke: "currentColor", strokeWidth: 1, "aria-hidden": true } as const;
  if (name === "fold") {
    return (
      <svg {...common}>
        <path d="M2 3h18M2 8h12M2 13h18" />
      </svg>
    );
  }
  if (name === "bars") {
    return (
      <svg {...common}>
        <path d="M3 13V8M8 13V4M13 13V6M18 13V2" />
      </svg>
    );
  }
  if (name === "out") {
    return (
      <svg {...common}>
        <path d="M4 12 L16 3 M16 3 H10 M16 3 V9" />
      </svg>
    );
  }
  if (name === "rule") {
    return (
      <svg {...common}>
        <path d="M2 4h18M2 8h12M2 12h18" />
      </svg>
    );
  }
  if (name === "home") {
    return (
      <svg {...common}>
        <path d="M3 8 L11 2 L19 8 V14 H3 Z" />
      </svg>
    );
  }
  if (name === "upload") {
    return (
      <svg {...common}>
        <path d="M11 13 V3 M7 7 L11 3 L15 7 M4 14 H18" />
      </svg>
    );
  }
  if (name === "login") {
    return (
      <svg {...common}>
        <circle cx="11" cy="5" r="2.5" />
        <path d="M5 14c1.2-2.4 3.2-3.5 6-3.5s4.8 1.1 6 3.5" />
      </svg>
    );
  }
  if (name === "terms") {
    return (
      <svg {...common}>
        <path d="M5 2h8l4 4v8H5Z M13 2v4h4 M7 9h8 M7 12h6" />
      </svg>
    );
  }
  if (name === "scan") {
    return (
      <svg {...common}>
        <ellipse cx="11" cy="8" rx="7" ry="5" />
        <path d="M11 3v10" />
      </svg>
    );
  }
  if (name === "brain") {
    return (
      <svg {...common}>
        <path d="M8 5c2-2 5-1 6 1 2-1 4 1 4 3 2 0 3 2 2 4-1 2 0 4 2 5-1 2-4 3-6 2-1 2-4 2-6 0-2 1-4-1-4-3 0-2 1-3 2-4-1-2 0-4 2-4 0-2 2-3 4-2z" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <ellipse cx="11" cy="8" rx="7" ry="5" />
      <path d="M11 3v10" />
    </svg>
  );
}

export function PageDisclaimer() {
  return <p className="bp-caption">{RESEARCH_DISCLAIMER}</p>;
}
