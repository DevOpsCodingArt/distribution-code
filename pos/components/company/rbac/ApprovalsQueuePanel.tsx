"use client";

import Link from "next/link";
import { useState, type ReactElement } from "react";
import type { PersonaRoleType } from "@/lib/auth/permissions-catalog";
import type { ApprovalStatus, MakerCheckerApprovalDto } from "@/lib/company/admin/admin-types";
import { APPROVAL_ACTION_LABELS, APPROVAL_STATUS_TONES, formatDateTime } from "../admin/admin-format";

export function ApprovalsQueuePanel({
  approvals,
  currentUserId,
  currentUserRole,
  busy,
  onResolve,
}: {
  approvals: MakerCheckerApprovalDto[];
  currentUserId: string;
  currentUserRole: PersonaRoleType;
  busy: boolean;
  onResolve: (approvalId: string, decision: "APPROVED" | "REJECTED", reason: string) => void;
}): ReactElement {
  const [filter, setFilter] = useState<"ALL" | ApprovalStatus>("PENDING");
  const [reasonsById, setReasonsById] = useState<Record<string, string>>({});
  const visible = approvals.filter((a) => (filter === "ALL" ? true : a.status === filter));

  const counts = {
    PENDING: approvals.filter((a) => a.status === "PENDING").length,
    APPROVED: approvals.filter((a) => a.status === "APPROVED").length,
    REJECTED: approvals.filter((a) => a.status === "REJECTED").length,
    ALL: approvals.length,
  };

  return (
    <div className="space-y-3.5">
      <div className="flex items-center gap-1.5 overflow-x-auto whitespace-nowrap text-xs font-semibold no-scrollbar">
        {(["PENDING", "APPROVED", "REJECTED", "ALL"] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={`min-h-11 md:min-h-8 shrink-0 rounded-full border px-3.5 py-1 transition-colors cursor-pointer ${
              filter === f
                ? "border-primary bg-primary-subtle text-primary"
                : "border-border bg-card text-muted-foreground hover:text-foreground"
            }`}
          >
            {f === "ALL" ? "All Requests" : f[0] + f.slice(1).toLowerCase()} ({counts[f]})
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-10 text-center">
          <p className="text-sm font-bold text-foreground">No maker-checker approvals in this view</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Floor price bargains, soft-lock overrides, credit gate holds, and stock write-offs appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((a) => {
            const selfBlocked = a.requestedByUserId === currentUserId && currentUserRole !== "OWNER_CEO";
            const decisionNote = reasonsById[a.id] ?? "";
            const refDisplay = a.referenceLabel
              ? `${a.referenceLabel}${a.partyName ? ` · ${a.partyName}` : ""}`
              : `${a.referenceEntityTable} · ${a.referenceEntityId.slice(0, 8)}`;

            return (
              <div key={a.id} className="rounded-2xl border border-border bg-card p-4">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-foreground">
                        {APPROVAL_ACTION_LABELS[a.actionType]}
                      </span>
                      <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${APPROVAL_STATUS_TONES[a.status]}`}>
                        {a.status}
                      </span>
                      <Link
                        href={`/company/logs?entityId=${encodeURIComponent(a.referenceEntityId)}`}
                        className="rounded-full border border-border bg-card-subtle px-2.5 py-0.5 font-mono text-[11px] font-semibold text-primary hover:underline"
                      >
                        {refDisplay}
                      </Link>
                    </div>
                    <p className="text-xs text-foreground">{a.requestReason}</p>
                    {(a.requestedAmountOrRate || a.thresholdFloorOrLimit) && (
                      <div className="inline-flex flex-wrap items-center gap-3 rounded-lg border border-border bg-card-subtle px-2.5 py-1 font-mono text-[11px]">
                        {a.requestedAmountOrRate && (
                          <span>
                            Requested: <strong className="text-foreground">Rs. {a.requestedAmountOrRate}</strong>
                          </span>
                        )}
                        {a.thresholdFloorOrLimit && (
                          <span>
                            Limit / Floor: <strong className="text-warning">Rs. {a.thresholdFloorOrLimit}</strong>
                          </span>
                        )}
                      </div>
                    )}
                    <p className="text-[11px] text-muted-foreground">
                      Requested by <strong>{a.requestedByName}</strong> · {formatDateTime(a.createdAt)} ·{" "}
                      {a.approvalMethod.replace(/_/g, " ")}
                    </p>
                    {a.approvedByName && (
                      <p className="text-[11px] text-muted-foreground">
                        Resolved by <strong>{a.approvedByName}</strong> · {formatDateTime(a.resolvedAt)}
                      </p>
                    )}
                  </div>

                  {a.status === "PENDING" && (
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      {selfBlocked ? (
                        <span className="rounded-full border border-warning-border bg-warning-subtle px-3 py-1 text-[11px] font-semibold text-warning">
                          Cannot self-approve
                        </span>
                      ) : (
                        <>
                          <input
                            aria-label="Approval decision note"
                            value={decisionNote}
                            onChange={(e) => setReasonsById((prev) => ({ ...prev, [a.id]: e.target.value }))}
                            placeholder="Decision note (optional)..."
                            className="min-h-11 md:min-h-9 w-full rounded-xl border border-input bg-input-background px-3 py-1.5 text-xs text-foreground sm:w-52"
                          />
                          <div className="flex shrink-0 items-center gap-2">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => onResolve(a.id, "REJECTED", decisionNote)}
                              className="min-h-11 md:min-h-9 flex-1 sm:flex-none rounded-xl border border-destructive-border bg-destructive-subtle px-3.5 text-xs font-semibold text-destructive disabled:opacity-50 cursor-pointer"
                            >
                              Reject
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => onResolve(a.id, "APPROVED", decisionNote)}
                              className="min-h-11 md:min-h-9 flex-1 sm:flex-none rounded-xl bg-success px-4 text-xs font-semibold text-success-foreground disabled:opacity-50 cursor-pointer"
                            >
                              Approve
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
