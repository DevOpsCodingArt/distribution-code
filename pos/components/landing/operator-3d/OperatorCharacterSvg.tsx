"use client";

import type { ReactElement } from "react";

interface OperatorCharacterSvgProps {
  look: { x: number; y: number };
  isScanning: boolean;
}

export function OperatorCharacterSvg({
  look,
  isScanning,
}: OperatorCharacterSvgProps): ReactElement {
  const headTranslateX = look.x * 9;
  const headTranslateY = look.y * 6;
  const armRotate = look.y * 10 - look.x * 6 + (isScanning ? -12 : 0);

  return (
    <g transform="translate(235, 38)">
      <path
        d="M22,92 C22,74 78,74 78,92 L86,162 L14,162 Z"
        fill="var(--primary)"
        stroke="var(--foreground)"
        strokeWidth="2"
      />
      <polygon
        points="40,78 50,106 60,78"
        fill="var(--card)"
        stroke="var(--border-strong)"
        strokeWidth="1.5"
      />
      <rect
        x="43"
        y="112"
        width="16"
        height="20"
        rx="3"
        fill="var(--card)"
        stroke="var(--border-strong)"
        strokeWidth="1.5"
      />

      <g
        style={{
          transform: `translate(${headTranslateX}px, ${headTranslateY}px)`,
          transition: "transform 90ms ease-out",
        }}
      >
        <rect
          x="42"
          y="62"
          width="16"
          height="18"
          rx="6"
          fill="var(--card-subtle)"
          stroke="var(--foreground)"
          strokeWidth="2"
        />
        <rect
          x="24"
          y="14"
          width="52"
          height="52"
          rx="22"
          fill="var(--card)"
          stroke="var(--foreground)"
          strokeWidth="2.2"
        />
        <path
          d="M24,32 C24,10 76,10 76,32 C64,24 36,24 24,32 Z"
          fill="var(--secondary)"
        />
        <rect
          x="31"
          y="32"
          width="40"
          height="13"
          rx="6"
          fill="var(--sidebar)"
          stroke="var(--primary)"
          strokeWidth="1.8"
        />
        <circle
          cx={43 + look.x * 3}
          cy={38.5 + look.y * 2}
          r="2.6"
          fill="var(--info)"
        />
        <circle
          cx={59 + look.x * 3}
          cy={38.5 + look.y * 2}
          r="2.6"
          fill="var(--info)"
        />
        <path
          d="M44,54 Q51,59 58,54"
          fill="none"
          stroke="var(--foreground)"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </g>

      <g
        style={{
          transformOrigin: "74px 98px",
          transform: `rotate(${armRotate}deg)`,
          transition: "transform 120ms ease-out",
        }}
      >
        <path
          d="M72,92 L118,122 L108,138 L64,110 Z"
          fill="var(--primary-hover)"
          stroke="var(--foreground)"
          strokeWidth="2"
        />
        <circle
          cx="116"
          cy="130"
          r="8"
          fill="var(--card)"
          stroke="var(--foreground)"
          strokeWidth="2"
        />
        <path
          d="M114,122 L142,116 L146,130 L124,134 L120,148 L112,146 Z"
          fill="var(--sidebar)"
          stroke="var(--primary)"
          strokeWidth="1.8"
        />
        <polygon
          points="145,123 205,152 165,172"
          fill="var(--info)"
          opacity={isScanning ? "0.55" : "0.22"}
        />
        <line
          x1="145"
          y1="123"
          x2="186"
          y2="162"
          stroke="var(--info)"
          strokeWidth={isScanning ? "3" : "1.8"}
          strokeDasharray="4 3"
        />
      </g>
    </g>
  );
}

