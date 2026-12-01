import type { ReactElement } from "react";

export default function CompanyLoading(): ReactElement {
  return <div className="min-h-[60dvh] w-full bg-background" aria-busy="true" />;
}
