"use client";

import type { ReactElement } from "react";
import type { PersonaRoleType } from "@/lib/auth/permissions-catalog";
import { simulateAccessPreview, type PricingVisibilityLevel } from "@/lib/auth/rbac-engine";

const PRICING_TONE: Record<PricingVisibilityLevel, string> = {
  COST_AND_MARGIN: "border-warning-border bg-warning-subtle text-warning",
  FLOOR_MSP: "border-primary/40 bg-primary-subtle text-primary",
  WHOLESALE: "border-info-border bg-info-subtle text-info",
  MRP_ONLY: "border-border bg-muted text-muted-foreground",
};

export function EffectiveAccessPreview({
  effectiveSlugs,
  roleType = "BILLING_OPERATOR_POS",
  title = "Live Access Preview",
}: {
  effectiveSlugs: readonly string[];
  roleType?: PersonaRoleType;
  title?: string;
}): ReactElement {
  const preview = simulateAccessPreview(effectiveSlugs, roleType);

  return (
    <div className="rounded-xl border border-border bg-card-subtle p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
          {title}
        </span>
        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
          <span className="rounded-full border border-border bg-card px-2 py-0.5 text-foreground">
            {preview.riskCounts.total} Total
          </span>
          {preview.riskCounts.FINANCIAL > 0 && (
            <span className="rounded-full border border-info-border bg-info-subtle px-2 py-0.5 text-info">
              {preview.riskCounts.FINANCIAL} Financial
            </span>
          )}
          {preview.riskCounts.SENSITIVE > 0 && (
            <span className="rounded-full border border-warning-border bg-warning-subtle px-2 py-0.5 text-warning">
              {preview.riskCounts.SENSITIVE} Sensitive
            </span>
          )}
          {preview.riskCounts.ADMIN > 0 && (
            <span className="rounded-full border border-destructive-border bg-destructive-subtle px-2 py-0.5 text-destructive">
              {preview.riskCounts.ADMIN} Admin
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-semibold text-muted-foreground mr-1">Screens:</span>
        {preview.visibleScreens.length === 0 ? (
          <span className="rounded-full border border-destructive-border bg-destructive-subtle px-2.5 py-0.5 text-[11px] font-semibold text-destructive">
            No Workspace Screens Unlocked
          </span>
        ) : (
          preview.visibleScreens.map((sc) => (
            <span
              key={sc.id}
              className="rounded-full border border-border bg-card px-2.5 py-0.5 text-[11px] font-medium text-foreground"
            >
              {sc.label}
            </span>
          ))
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 text-[11px]">
        <span className="font-semibold text-muted-foreground">Pricing Privacy:</span>
        <span className={`rounded-full border px-2.5 py-0.5 font-semibold ${PRICING_TONE[preview.pricingVisibility]}`}>
          {preview.pricingLabel}
        </span>
      </div>
    </div>
  );
}
