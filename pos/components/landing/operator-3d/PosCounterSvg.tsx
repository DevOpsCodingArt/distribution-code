"use client";

import type { ReactElement } from "react";

interface PosCounterSvgProps {
  isScanning: boolean;
}

export function PosCounterSvg({
  isScanning,
}: PosCounterSvgProps): ReactElement {
  return (
    <g transform="translate(175, 162)">
      <polygon
        points="115,0 0,52 115,104 230,52"
        fill="var(--card)"
        stroke="var(--border-strong)"
        strokeWidth="2"
      />
      <polygon
        points="0,52 115,104 115,154 0,102"
        fill="var(--card-subtle)"
        stroke="var(--border-strong)"
        strokeWidth="2"
      />
      <polygon
        points="230,52 115,104 115,154 230,102"
        fill="var(--border)"
        stroke="var(--border-strong)"
        strokeWidth="2"
      />

      <g transform="translate(56, -24)">
        <polygon points="32,58 22,74 44,74" fill="var(--secondary)" />
        <polygon
          points="0,12 68,0 68,48 0,60"
          fill="var(--sidebar)"
          stroke="var(--primary)"
          strokeWidth="2"
        />
        <line
          x1="10"
          y1="18"
          x2="54"
          y2="10"
          stroke="var(--info)"
          strokeWidth="3"
        />
        <line
          x1="10"
          y1="28"
          x2="44"
          y2="22"
          stroke="var(--success)"
          strokeWidth="3"
        />
        <line
          x1="10"
          y1="38"
          x2="58"
          y2="30"
          stroke="var(--primary)"
          strokeWidth="3"
        />
      </g>

      <g
        transform={`translate(${isScanning ? 142 : 136}, -8)`}
        style={{ transition: "transform 180ms ease-out" }}
      >
        <polygon
          points="36,0 4,16 36,32 68,16"
          fill="var(--warning-subtle)"
          stroke="var(--warning)"
          strokeWidth="1.8"
        />
        <polygon
          points="4,16 36,32 36,64 4,48"
          fill="var(--card)"
          stroke="var(--warning)"
          strokeWidth="1.8"
        />
        <polygon
          points="68,16 36,32 36,64 68,48"
          fill="var(--card-subtle)"
          stroke="var(--warning)"
          strokeWidth="1.8"
        />
        <rect
          x="14"
          y="28"
          width="14"
          height="10"
          fill="var(--foreground)"
          transform="skewY(24)"
        />
      </g>
    </g>
  );
}

