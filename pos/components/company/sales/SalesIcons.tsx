import type { ReactElement } from "react";

export type SalesIconName =
  | "search"
  | "store"
  | "receipt"
  | "truck"
  | "arrowLeft"
  | "plus"
  | "minus"
  | "trash"
  | "edit"
  | "grid"
  | "list"
  | "cash"
  | "card"
  | "credit"
  | "clock"
  | "transfer"
  | "shield"
  | "check"
  | "printer"
  | "barcode"
  | "x"
  | "package"
  | "lock"
  | "undo"
  | "chevronDown"
  | "tag"
  | "mapPin"
  | "phone"
  | "layers";

const PATHS: Record<SalesIconName, readonly string[]> = {
  search: ["M11 19a8 8 0 100-16 8 8 0 000 16z", "m21 21-4.35-4.35"],
  store: ["M3 21h18", "M4 10h16v11H4V10z", "M2 10l2-6h16l2 6", "M9 21v-6h6v6"],
  receipt: ["M4 3h16v18l-3-2-3 2-2-2-2 2-3-2-3 2V3z", "M8 8h8", "M8 12h6"],
  truck: [
    "M1 3h15v13H1z",
    "M16 8h4l3 3v5h-7V8z",
    "M5.5 21a2.5 2.5 0 100-5 2.5 2.5 0 000 5z",
    "M18.5 21a2.5 2.5 0 100-5 2.5 2.5 0 000 5z",
  ],
  arrowLeft: ["M19 12H5", "m12 19-7-7 7-7"],
  plus: ["M12 5v14", "M5 12h14"],
  minus: ["M5 12h14"],
  trash: ["M3 6h18", "M8 6V4h8v2", "M6 6l1 14h10l1-14"],
  edit: ["M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7", "M18.5 2.5a2.12 2.12 0 013 3L12 15l-4 1 1-4 9.5-9.5z"],
  grid: ["M3 3h7v7H3z", "M14 3h7v7h-7z", "M3 14h7v7H3z", "M14 14h7v7h-7z"],
  list: ["M8 6h13", "M8 12h13", "M8 18h13", "M3 6h.01", "M3 12h.01", "M3 18h.01"],
  cash: ["M2 6h20v12H2z", "M12 15a3 3 0 100-6 3 3 0 000 6z", "M6 12h.01", "M18 12h.01"],
  card: ["M2 5h20v14H2z", "M2 10h20", "M6 15h4"],
  credit: ["M4 4h16v16H4z", "M8 9h8", "M8 13h8", "M8 17h5"],
  clock: ["M12 22a10 10 0 100-20 10 10 0 000 20z", "M12 6v6l4 2"],
  transfer: ["M17 3l4 4-4 4", "M3 7h18", "M7 21l-4-4 4-4", "M21 17H3"],
  shield: ["M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z", "M9 12l2 2 4-4"],
  check: ["M20 6L9 17l-5-5"],
  printer: ["M6 9V2h12v7", "M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2", "M6 14h12v8H6z"],
  barcode: ["M3 5v14", "M7 5v14", "M10 5v14", "M14 5v14", "M17 5v14", "M21 5v14"],
  x: ["M18 6L6 18", "M6 6l12 12"],
  package: [
    "M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16z",
    "M3.3 7L12 12l8.7-5",
    "M12 22V12",
  ],
  lock: ["M5 11h14v10H5z", "M8 11V7a4 4 0 018 0v4"],
  undo: ["M3 7v6h6", "M21 17a9 9 0 00-9-9 9 9 0 00-6 2.3L3 13"],
  chevronDown: ["m6 9 6 6 6-6"],
  tag: ["M20.59 13.41l-7.17 7.17a2 2 0 01-2.83 0L2 12V2h10l8.59 8.59a2 2 0 010 2.82z", "M7 7h.01"],
  mapPin: ["M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z", "M12 13a3 3 0 100-6 3 3 0 000 6z"],
  phone: ["M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07 19.5 19.5 0 01-6-6 19.79 19.79 0 01-3.07-8.67A2 2 0 014.11 2h3a2 2 0 012 1.72c.127.96.361 1.903.7 2.81a2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0122 16.92z"],
  layers: ["M12 2L2 7l10 5 10-5-10-5z", "M2 17l10 5 10-5", "M2 12l10 5 10-5"],
};

export function SalesIcon({
  name,
  className = "h-4 w-4 shrink-0",
}: {
  name: SalesIconName;
  className?: string;
}): ReactElement {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.85}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {PATHS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
