"use client";

import type { ReactElement } from "react";

export function WarehousePalletSvg(): ReactElement {
  return (
    <>
      <polygon
        points="280,310 60,215 280,125 500,215"
        fill="var(--card-subtle)"
        stroke="var(--border-strong)"
        strokeWidth="2"
      />
      <polygon
        points="60,215 280,310 280,324 60,229"
        fill="var(--border)"
      />
      <polygon
        points="500,215 280,310 280,324 500,229"
        fill="var(--border-strong)"
      />

      <g transform="translate(88, 128)">
        <polygon
          points="55,35 5,60 55,85 105,60"
          fill="var(--card)"
          stroke="var(--border-strong)"
          strokeWidth="1.5"
        />
        <polygon
          points="5,60 55,85 55,125 5,100"
          fill="var(--card-subtle)"
          stroke="var(--border-strong)"
          strokeWidth="1.5"
        />
        <polygon
          points="105,60 55,85 55,125 105,100"
          fill="var(--border)"
          stroke="var(--border-strong)"
          strokeWidth="1.5"
        />
        <polygon
          points="55,0 15,20 55,40 95,20"
          fill="var(--primary-subtle)"
          stroke="var(--primary)"
          strokeWidth="1.5"
        />
        <polygon
          points="15,20 55,40 55,72 15,52"
          fill="var(--card)"
          stroke="var(--primary)"
          strokeWidth="1.5"
        />
        <polygon
          points="95,20 55,40 55,72 95,52"
          fill="var(--card-subtle)"
          stroke="var(--primary)"
          strokeWidth="1.5"
        />
      </g>
    </>
  );
}

