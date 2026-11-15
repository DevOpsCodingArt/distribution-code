"use client";

import { useState, type MouseEvent, type ReactElement } from "react";
import { OperatorCharacterSvg } from "./operator-3d/OperatorCharacterSvg";
import { PosCounterSvg } from "./operator-3d/PosCounterSvg";
import {
  ScanStatusCard,
  type ScannedCartonItem,
} from "./operator-3d/ScanStatusCard";
import { WarehousePalletSvg } from "./operator-3d/WarehousePalletSvg";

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
          <WarehousePalletSvg />
          <OperatorCharacterSvg look={look} isScanning={isScanning} />
          <PosCounterSvg isScanning={isScanning} />
        </svg>

        <ScanStatusCard item={currentItem} />
      </div>

      <div className="relative z-20 pt-3 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
        <span>Move cursor to aim operator scanner</span>
        <span className="font-mono font-semibold text-primary">
          Click to scan carton →
        </span>
      </div>
    </div>
  );
}
