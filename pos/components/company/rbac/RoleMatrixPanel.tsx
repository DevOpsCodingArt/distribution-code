"use client";

import { useState, type ReactElement } from "react";
import {
  getPermissionMeta,
  RBAC_DOMAINS,
  type RbacRiskTier,
} from "@/lib/auth/rbac-catalog-meta";
import type { PermissionCatalogItemDto, PermissionGroupDto } from "@/lib/company/admin/admin-types";

type MatrixFilter = "ALL" | "SENSITIVE" | "DIFF";

const RISK_PILL: Record<RbacRiskTier, string> = {
  STANDARD: "",
  FINANCIAL: "border-info-border bg-info-subtle text-info",
  SENSITIVE: "border-warning-border bg-warning-subtle text-warning",
  ADMIN: "border-destructive-border bg-destructive-subtle text-destructive",
};

export function RoleMatrixPanel({
  groups,
  catalog,
  onInspectRole,
}: {
  groups: PermissionGroupDto[];
  catalog: PermissionCatalogItemDto[];
  onInspectRole: (groupId: string) => void;
}): ReactElement {
  const [filter, setFilter] = useState<MatrixFilter>("ALL");
  const [search, setSearch] = useState("");

  const groupSets = new Map(groups.map((g) => [g.id, new Set(g.permissionSlugs)]));
  const q = search.trim().toLowerCase();

  const domainRows = RBAC_DOMAINS.map((dom) => {
    const items = catalog
      .map((c) => ({ item: c, meta: getPermissionMeta(c.slug) }))
      .filter(({ item, meta }) => {
        if (meta.domain !== dom.id) return false;
        if (filter === "SENSITIVE" && meta.riskTier === "STANDARD") return false;
        if (filter === "DIFF" && groups.length > 1) {
          const firstHas = groupSets.get(groups[0].id)?.has(item.slug) ?? false;
          const allSame = groups.every((g) => (groupSets.get(g.id)?.has(item.slug) ?? false) === firstHas);
          if (allSame) return false;
        }
        if (
          q &&
          !meta.label.toLowerCase().includes(q) &&
          !meta.summary.toLowerCase().includes(q) &&
          !item.slug.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      });
    return { dom, items };
  }).filter((d) => d.items.length > 0);

  return (
    <div className="space-y-3 rounded-2xl border border-border bg-card p-3.5 sm:p-4">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1.5 overflow-x-auto whitespace-nowrap text-xs font-semibold no-scrollbar">
          {(
            [
              ["ALL", "All Capabilities"],
              ["SENSITIVE", "Financial & Sensitive"],
              ["DIFF", "Differences Only"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`min-h-11 md:min-h-8 shrink-0 rounded-full border px-3.5 py-1 transition-colors cursor-pointer ${
                filter === id
                  ? "border-primary bg-primary-subtle text-primary"
                  : "border-border bg-background text-muted-foreground hover:text-foreground"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <input
          type="search"
          aria-label="Filter capabilities in matrix"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search capability..."
          className="min-h-11 md:min-h-8 w-full sm:w-64 rounded-xl border border-input bg-input-background px-3 py-1.5 text-xs text-foreground"
        />
      </div>

      {groups.length === 0 ? (
        <p className="py-10 text-center text-xs text-muted-foreground">No roles created yet.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full min-w-[680px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-card-subtle">
                <th className="sticky left-0 z-10 min-w-[240px] bg-card-subtle px-3 py-2.5 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                  Capability
                </th>
                {groups.map((g) => (
                  <th key={g.id} className="min-w-[120px] px-2.5 py-2 text-center align-bottom">
                    <button
                      type="button"
                      onClick={() => onInspectRole(g.id)}
                      className="group inline-flex flex-col items-center gap-0.5 text-center cursor-pointer"
                    >
                      <span className="font-semibold text-foreground group-hover:text-primary group-hover:underline">
                        {g.groupName}
                      </span>
                      <span className="font-mono text-[10px] font-normal text-muted-foreground">
                        {g.permissionSlugs.length} caps · {g.memberCount} staff
                      </span>
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {domainRows.length === 0 ? (
                <tr>
                  <td colSpan={groups.length + 1} className="px-4 py-8 text-center text-xs text-muted-foreground">
                    No capabilities match the current filter.
                  </td>
                </tr>
              ) : (
                domainRows.map(({ dom, items }) => (
                  <DomainMatrixSection
                    key={dom.id}
                    domainTitle={dom.title}
                    items={items}
                    groups={groups}
                    groupSets={groupSets}
                  />
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function DomainMatrixSection({
  domainTitle,
  items,
  groups,
  groupSets,
}: {
  domainTitle: string;
  items: Array<{ item: PermissionCatalogItemDto; meta: ReturnType<typeof getPermissionMeta> }>;
  groups: PermissionGroupDto[];
  groupSets: Map<string, Set<string>>;
}): ReactElement {
  return (
    <>
      <tr className="bg-muted/60">
        <td
          colSpan={groups.length + 1}
          className="px-3 py-1.5 text-[11px] font-bold uppercase tracking-wide text-muted-foreground"
        >
          {domainTitle}
        </td>
      </tr>
      {items.map(({ item, meta }) => (
        <tr key={item.slug} className="hover:bg-card-subtle/60">
          <td className="sticky left-0 z-10 bg-card px-3 py-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-semibold text-foreground">{meta.label}</span>
              {meta.riskTier !== "STANDARD" && (
                <span className={`rounded-full border px-1.5 py-0.5 text-[9.5px] font-bold ${RISK_PILL[meta.riskTier]}`}>
                  {meta.riskTier}
                </span>
              )}
            </div>
            <p className="text-[10.5px] text-muted-foreground">{meta.summary}</p>
          </td>
          {groups.map((g) => {
            const has = groupSets.get(g.id)?.has(item.slug) ?? false;
            return (
              <td key={g.id} className="px-2.5 py-2 text-center">
                {has ? (
                  <span
                    aria-label="Allowed"
                    className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-success-border bg-success-subtle text-xs font-bold text-success"
                  >
                    ✓
                  </span>
                ) : (
                  <span aria-label="Blocked" className="text-muted-foreground/50">
                    —
                  </span>
                )}
              </td>
            );
          })}
        </tr>
      ))}
    </>
  );
}
