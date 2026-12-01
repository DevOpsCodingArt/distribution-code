import type { ReactElement } from "react";

export default function AdminLoading(): ReactElement {
  return <div className="min-h-[60dvh] w-full bg-background" aria-busy="true" />;
}
