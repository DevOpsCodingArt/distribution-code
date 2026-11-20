"use client";

import { useState, type ReactElement } from "react";
import type { ApprovalStatus, MakerCheckerApprovalDto } from "@/lib/company/admin/admin-types";
import { APPROVAL_ACTION_LABELS, APPROVAL_STATUS_TONES, formatDateTime } from "../admin/admin-format";

export function ApprovalsQueuePanel({
  approvals,
  busy,
  onResolve,
}: {
  approvals: MakerCheckerApprovalDto[];
  busy: boolean;
  onResolve: (approvalId: string, decision: "APPROVED" | "REJECTED") => void;
}): ReactElement {
  const [filter, setFilter] = useState<"ALL" | ApprovalStatus>("PENDING");
  const visible = approvals.filter((a) => (filter === "ALL" ? true : a.status === filter));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold">
        {(["PENDING", "APPROVED", "REJECTED", "ALL"] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={`rounded-full border px-3 py-1 transition-colors ${
              filter === f
                ? "border-primary bg-primary-subtle text-primary"
                : "border-border-subtle bg-card text-muted-foreground hover:text-foreground"
            }`}
          >
            {f === "ALL" ? "All Requests" : f[0] + f.slice(1).toLowerCase()}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="rounded-2xl border border-border-subtle bg-card p-10 text-center shadow-sm">
          <p className="text-sm font-bold text-foreground">No maker-checker approvals in this view</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Floor price bargains, soft-lock overrides, credit gate overrides, and stock write-offs queue here.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((a) => (
            <div key={a.id} className="rounded-2xl border border-border-subtle bg-card p-4 shadow-sm">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-foreground">{APPROVAL_ACTION_LABELS[a.actionType]}</span>
                    <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${APPROVAL_STATUS_TONES[a.status]}`}>
                      {a.status}
                    </span>
                    <span className="font-mono text-xs text-muted-foreground">{a.referenceEntityTable}</span>
                  </div>
                  <p className="text-xs text-foreground">{a.requestReason}</p>
                  <p className="text-[11px] text-muted-foreground">
                    Requested by {a.requestedByName} · {formatDateTime(a.createdAt)}
                    {a.requestedAmountOrRate ? ` · Requested: Rs. ${a.requestedAmountOrRate}` : ""}
                    {a.thresholdFloorOrLimit ? ` vs Floor/Limit: Rs. ${a.thresholdFloorOrLimit}` : ""}
                  </p>
                  {a.approvedByName && (
                    <p className="text-[11px] text-muted-foreground">
                      Resolved by {a.approvedByName} · {formatDateTime(a.resolvedAt)}
                    </p>
                  )}
                </div>

                {a.status === "PENDING" && (
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onResolve(a.id, "REJECTED")}
                      className="rounded-full border border-destructive-border bg-destructive-subtle px-3.5 py-1.5 text-xs font-semibold text-destructive disabled:opacity-50"
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onResolve(a.id, "APPROVED")}
                      className="rounded-full bg-success px-4 py-1.5 text-xs font-semibold text-success-foreground disabled:opacity-50"
                    >
                      Approve
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
