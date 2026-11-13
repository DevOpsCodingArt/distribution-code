"use client";

import { useState, type MouseEvent, type ReactElement } from "react";

interface ScannedCartonItem {
  code: string;
  name: string;
  tierPrice: string;
  status: string;
}

const CARTON_QUEUE: readonly ScannedCartonItem[] = [
  {
    code: "SKU-104 · CTN x24",
    name: "Wholesale Master Carton",
    tierPrice: "Rs. 4,800",
    status: "FEFO BATCH #B09 VERIFIED",
  },
  {
    code: "SKU-219 · DOZ x12",
    name: "Retail Counter Pack",
    tierPrice: "Rs. 1,950",
    status: "3-TIER RATE APPLIED",
  },
  {
    code: "SKU-308 · DEPOT 3PL",
    name: "Principal Consignment Box",
    tierPrice: "Rs. 6,200",
    status: "GL & KHATA SYNCED",
  },
] as const;

/**
 * Interactive 3D POS Operator & Distribution Counter Scene
 * - Mouse movement tilts the 3D stage and makes the operator head & scanner track the cursor.
 * - Clicking triggers a barcode laser scan across the 3D carton and updates the live POS screen.
 */
export function InteractiveOperator3D(): ReactElement {
  const [look, setLook] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [scanIndex, setScanIndex] = useState<number>(0);
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [scanCount, setScanCount] = useState<number>(14);

  const currentItem = CARTON_QUEUE[scanIndex % CARTON_QUEUE.length];

  function handleMouseMove(e: MouseEvent<HTMLDivElement>): void {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    setLook({ x: nx, y: ny });
  }

  function handleMouseLeave(): void {
    setLook({ x: 0, y: 0 });
  }

  function handleTriggerScan(): void {
    setIsScanning(true);
    setScanIndex((prev) => prev + 1);
    setScanCount((prev) => prev + 1);
    window.setTimeout(() => setIsScanning(false), 550);
  }

  const stageRotateX = -look.y * 8;
  const stageRotateY = look.x * 11;
  const headTranslateX = look.x * 9;
  const headTranslateY = look.y * 6;
  const armRotate = look.y * 10 - look.x * 6 + (isScanning ? -12 : 0);

  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onClick={handleTriggerScan}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handleTriggerScan();
        }
      }}
      aria-label="Interactive 3D POS Operator and Warehouse Counter — Click to Scan Carton"
      className="relative w-full h-[430px] sm:h-[470px] rounded-lg bg-card border border-border p-5 flex flex-col justify-between select-none overflow-hidden cursor-pointer"
      style={{ perspective: "1100px" }}
    >
      {/* Top Status Strip */}
      <div className="relative z-20 flex items-center justify-between border-b border-border pb-3">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-success" />
          <span className="typo-mono-badge text-foreground">
            INTERACTIVE 3D OPERATOR &amp; POS TERMINAL
          </span>
        </div>
        <span className="typo-mono-badge px-2.5 py-0.5 rounded-xs bg-primary-subtle text-primary border border-border">
          CLICK SCENE TO SCAN CARTON ({scanCount})
        </span>
      </div>

      {/* Main 3D Tilt Stage (Operator + POS Counter + 3D Cartons + Hologram) */}
      <div
        className="relative flex-1 flex items-center justify-center transition-transform duration-150 ease-out"
        style={{
          transformStyle: "preserve-3d",
          transform: `rotateX(${stageRotateX}deg) rotateY(${stageRotateY}deg)`,
        }}
      >
        <svg
          viewBox="0 0 560 330"
          className="w-full h-full max-h-[330px] overflow-visible"
          aria-hidden="true"
        >
          {/* ==============================================================
           * 1. ISOMETRIC FLOOR PLATFORM SLAB (3D Base)
           * ============================================================== */}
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

          {/* ==============================================================
           * 2. LEFT WAREHOUSE PALLET & 3D STACKED DISTRIBUTION CARTONS
           * ============================================================== */}
          <g transform="translate(88, 128)">
            {/* Bottom Carton */}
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
            {/* Top Stacked Carton */}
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

          {/* ==============================================================
           * 3. 3D HUMAN OPERATOR CHARACTER (Interactive Head & Scanner Arm)
           * ============================================================== */}
          <g transform="translate(235, 38)">
            {/* Operator Torso / Smart Uniform */}
            <path
              d="M22,92 C22,74 78,74 78,92 L86,162 L14,162 Z"
              fill="var(--primary)"
              stroke="var(--foreground)"
              strokeWidth="2"
            />
            {/* Collar / ID Lanyard */}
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

            {/* Interactive Operator Head & Visor (Follows Cursor) */}
            <g
              style={{
                transform: `translate(${headTranslateX}px, ${headTranslateY}px)`,
                transition: "transform 90ms ease-out",
              }}
            >
              {/* Neck */}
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
              {/* 3D Head */}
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
              {/* Stylized Hair / Cap */}
              <path
                d="M24,32 C24,10 76,10 76,32 C64,24 36,24 24,32 Z"
                fill="var(--secondary)"
              />
              {/* Smart AR POS Visor / Glasses */}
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
              {/* Glowing Eye Pupils Inside Visor */}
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
              {/* Friendly Confident Smile */}
              <path
                d="M44,54 Q51,59 58,54"
                fill="none"
                stroke="var(--foreground)"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </g>

            {/* Interactive Right Arm + 3D Barcode Scanner Gun */}
            <g
              style={{
                transformOrigin: "74px 98px",
                transform: `rotate(${armRotate}deg)`,
                transition: "transform 120ms ease-out",
              }}
            >
              {/* Arm Sleeve */}
              <path
                d="M72,92 L118,122 L108,138 L64,110 Z"
                fill="var(--primary-hover)"
                stroke="var(--foreground)"
                strokeWidth="2"
              />
              {/* Hand */}
              <circle
                cx="116"
                cy="130"
                r="8"
                fill="var(--card)"
                stroke="var(--foreground)"
                strokeWidth="2"
              />
              {/* Handheld 3D Barcode Scanner */}
              <path
                d="M114,122 L142,116 L146,130 L124,134 L120,148 L112,146 Z"
                fill="var(--sidebar)"
                stroke="var(--primary)"
                strokeWidth="1.8"
              />
              {/* Laser Beam Ray Aiming at the Counter Carton */}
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

          {/* ==============================================================
           * 4. 3D ISOMETRIC HYBRID POS COUNTER DESK & DUAL TERMINAL
           * ============================================================== */}
          <g transform="translate(175, 162)">
            {/* Counter Top Surface */}
            <polygon
              points="115,0 0,52 115,104 230,52"
              fill="var(--card)"
              stroke="var(--border-strong)"
              strokeWidth="2"
            />
            {/* Counter Left Front Wall */}
            <polygon
              points="0,52 115,104 115,154 0,102"
              fill="var(--card-subtle)"
              stroke="var(--border-strong)"
              strokeWidth="2"
            />
            {/* Counter Right Front Wall */}
            <polygon
              points="230,52 115,104 115,154 230,102"
              fill="var(--border)"
              stroke="var(--border-strong)"
              strokeWidth="2"
            />

            {/* 3D Touchscreen POS Monitor on Counter */}
            <g transform="translate(56, -24)">
              {/* Stand */}
              <polygon
                points="32,58 22,74 44,74"
                fill="var(--secondary)"
              />
              {/* Screen Frame */}
              <polygon
                points="0,12 68,0 68,48 0,60"
                fill="var(--sidebar)"
                stroke="var(--primary)"
                strokeWidth="2"
              />
              {/* Screen UI Bars */}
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

            {/* 3D Carton Being Scanned on Counter Conveyor */}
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
              {/* Barcode Sticker on Box */}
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
        </svg>

        {/* Floating 3D Holographic Live Scan Card (Moves in Z-Space) */}
        <div
          className="absolute bottom-3 left-3 right-3 sm:left-auto sm:right-4 sm:w-64 rounded-md bg-sidebar text-sidebar-foreground border border-sidebar-border p-3 shadow-sm"
          style={{ transform: "translateZ(40px)" }}
        >
          <div className="flex items-center justify-between text-[11px] font-mono text-sidebar-muted">
            <span>{currentItem.code}</span>
            <span className="text-success font-semibold">● SCANNED</span>
          </div>
          <div className="text-xs font-semibold text-sidebar-foreground mt-1">
            {currentItem.name}
          </div>
          <div className="flex items-center justify-between mt-1.5 pt-1.5 border-t border-sidebar-border">
            <span className="font-mono text-[10px] text-info">
              {currentItem.status}
            </span>
            <span className="font-mono text-sm font-bold text-sidebar-foreground tabular-nums">
              {currentItem.tierPrice}
            </span>
          </div>
        </div>
      </div>

      {/* Bottom Interactive Hint Footer */}
      <div className="relative z-20 pt-3 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
        <span>Move cursor to aim operator scanner</span>
        <span className="font-mono font-semibold text-primary">
          Click to scan carton →
        </span>
      </div>
    </div>
  );
}
