"use client";

import dynamic from "next/dynamic";
import type { ReactElement } from "react";

const LazyAgentation = dynamic(
  () => import("agentation").then((mod) => mod.Agentation),
  { ssr: false }
);

export function DevAgentation(): ReactElement {
  return <LazyAgentation />;
}
