import { redirect } from "next/navigation";
import type { ReactElement } from "react";
import { ModuleSectionFrame } from "@/components/shell/ModuleSectionFrame";
import { requirePageSession } from "@/lib/auth/page-guard";

export default async function CompanyPosPage(): Promise<ReactElement> {
  const session = await requirePageSession(["pos.counter_bill"], "/company/pos");
  if (!session.brandConfig.enablePosCounter) {
    redirect(
      session.homeRoute !== "/company/pos" ? session.homeRoute : "/unauthorized"
    );
  }

  const subViews = [
    "Counter Billing (F1-F10)",
    "Held Bills",
    "Counter Returns",
    "Cashier X/Z Shifts",
    ...(session.permissions.includes("pos.override_floor_price")
      ? ["Floor Price Override Enabled"]
      : []),
  ];

  return (
    <ModuleSectionFrame
      badge="COMPANY · D-01 POS TERMINAL"
      title="Counter POS Terminal"
      description="Keyboard-first barcode scanning, 3-tier dynamic pricing, MSP floor guard, and multi-tender split."
      subViews={subViews}
    />
  );
}
