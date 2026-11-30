"use client";

import dynamic from "next/dynamic";
import { useSyncExternalStore, type ReactElement } from "react";
import { isMobileNativeShell, isTauriDesktop } from "@/lib/native/native-bridge";

const LazyAgentation = dynamic(
  () => import("agentation").then((mod) => mod.Agentation),
  { ssr: false }
);

const noopSubscribe = (): (() => void) => () => { };
const isInNativeShell = (): boolean => isTauriDesktop() || isMobileNativeShell();

export function DevAgentation(): ReactElement | null {
  const inNativeShell = useSyncExternalStore(
    noopSubscribe,
    isInNativeShell,
    () => false
  );
  if (inNativeShell) return null;
  return <LazyAgentation />;
}
