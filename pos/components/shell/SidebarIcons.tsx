import type { ReactElement } from "react";
import type { SidebarIconKey } from "@/config/sidebar-tabs";

const ICON_PATHS: Record<SidebarIconKey, readonly string[]> = {
  overview: [
    "M3 10.5L12 3l9 7.5V20a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1v-9.5z",
  ],
  pos: [
    "M3 7h18v11a2 2 0 01-2 2H5a2 2 0 01-2-2V7z",
    "M7 7V5a2 2 0 012-2h6a2 2 0 012 2v2",
    "M7 12h4m-4 4h2m6-4h2m-2 4h2",
  ],
  dispatch: [
    "M1 3h15v13H1z",
    "M16 8h4l3 3v5h-7V8z",
    "M5.5 21a2.5 2.5 0 100-5 2.5 2.5 0 000 5z",
    "M18.5 21a2.5 2.5 0 100-5 2.5 2.5 0 000 5z",
  ],
  inventory: [
    "M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16z",
    "M3.3 7L12 12l8.7-5M12 22V12",
  ],
  retailers: [
    "M3 21h18M4 10h16v11H4V10zM2 10l2-6h16l2 6",
    "M9 21v-6h6v6",
  ],
  endUsers: [
    "M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2",
    "M12 11a4 4 0 100-8 4 4 0 000 8z",
  ],
  staff: [
    "M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2",
    "M9 11a4 4 0 100-8 4 4 0 000 8z",
    "M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75",
  ],
  rbac: [
    "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z",
    "M9 12l2 2 4-4",
  ],
  logs: [
    "M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z",
    "M14 2v6h6M8 13h8M8 17h5",
  ],
  orders: [
    "M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2",
    "M9 5a2 2 0 012-2h2a2 2 0 012 2v0a2 2 0 01-2 2h-2a2 2 0 01-2-2z",
    "M9 12h6m-6 4h4",
  ],
  finance: [
    "M4 4h16v16H4z",
    "M8 9h8M8 13h8M8 17h5",
  ],
  settings: [
    "M12 15a3 3 0 100-6 3 3 0 000 6z",
    "M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 01-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9c.26.6.77 1 1.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z",
  ],
  tenants: [
    "M3 21h18M5 21V7l8-4v18M19 21V11l-6-4",
    "M9 9v.01M9 13v.01M9 17v.01",
  ],
  plans: [
    "M4 6h16M4 12h16M4 18h10",
  ],
  permissions: [
    "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z",
  ],
  audit: [
    "M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z",
    "M14 2v6h6M9 13h6M9 17h6",
  ],
  shop: [
    "M6 2L3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4z",
    "M3 6h18",
    "M16 10a4 4 0 01-8 0",
  ],
  cart: [
    "M9 21a1 1 0 100-2 1 1 0 000 2zm11 0a1 1 0 100-2 1 1 0 000 2z",
    "M1 1h4l2.68 13.39a2 2 0 002 1.61h9.72a2 2 0 002-1.61L23 6H6",
  ],
  khata: [
    "M2 6h20v12H2z",
    "M6 10h4m-4 4h6m4-2h2",
  ],
  claims: [
    "M12 9v4m0 4h.01",
    "M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z",
  ],
  account: [
    "M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2",
    "M12 11a4 4 0 100-8 4 4 0 000 8z",
  ],
};

export function SidebarNavIcon({
  name,
  className = "w-4 h-4 shrink-0",
}: {
  name: SidebarIconKey;
  className?: string;
}): ReactElement {
  const paths = ICON_PATHS[name];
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
      {paths.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

export function UtilityIcon({
  kind,
  className = "w-4 h-4 shrink-0",
}: {
  kind: "menu" | "close" | "sun" | "moon" | "logout" | "collapse" | "expand";
  className?: string;
}): ReactElement {
  const map: Record<typeof kind, readonly string[]> = {
    menu: ["M4 6h16M4 12h16M4 18h16"],
    close: ["M6 6l12 12M18 6l-12 12"],
    sun: [
      "M12 17a5 5 0 100-10 5 5 0 000 10z",
      "M12 1v2m0 18v2M4.22 4.22l1.42 1.42m12.72 12.72l1.42 1.42M1 12h2m18 0h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42",
    ],
    moon: ["M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"],
    logout: [
      "M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4",
      "M16 17l5-5-5-5M21 12H9",
    ],
    collapse: ["M15 18l-6-6 6-6"],
    expand: ["M9 18l6-6-6-6"],
  };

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
      {map[kind].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
