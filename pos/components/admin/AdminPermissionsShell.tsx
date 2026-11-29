"use client";

import { useState, type ReactElement } from "react";
import { ScrollableTabStrip } from "@/components/ui/ScrollableTabStrip";
import type { AdminPermissionsPayload } from "@/lib/admin/admin-types";

export function AdminPermissionsShell({
  initialData,
}: {
  initialData: AdminPermissionsPayload;
}): ReactElement {
  const [tab, setTab] = useState<"CATALOG" | "ROLES">("CATALOG");
  const [search, setSearch] = useState("");

  const q = search.trim().toLowerCase();
  const filteredPerms = initialData.permissions.filter((p) =>
    !q
      ? true
      : p.slug.toLowerCase().includes(q) ||
        p.moduleName.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
  );

  const byModule = new Map<string, typeof filteredPerms>();
  for (const p of filteredPerms) {
    const arr = byModule.get(p.moduleName) ?? [];
    arr.push(p);
    byModule.set(p.moduleName, arr);
  }

  return (
    <section className="space-y-4">
      <div>
        <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-foreground">
          Global RBAC Permission Catalog
        </h1>
        <p className="text-xs text-muted-foreground">
          Canonical module.action slugs and default persona permission templates across all tenants.
        </p>
      </div>

      <ScrollableTabStrip
        ariaLabel="RBAC catalog views"
        activeId={tab}
        onSelect={setTab}
        tabs={[
          { id: "CATALOG", label: "Permission Catalog", count: initialData.permissions.length },
          { id: "ROLES", label: "Role Default Templates", count: initialData.roleTemplates.length },
        ]}
      />

      {tab === "CATALOG" && (
        <div className="space-y-3">
          <input
            type="search"
            enterKeyHint="search"
            aria-label="Search permissions"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by module, slug, or description..."
            className="min-h-11 md:min-h-9 w-full rounded-xl border border-input bg-input-background px-3.5 text-xs text-foreground"
          />

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {[...byModule.entries()].map(([mod, list]) => (
              <div key={mod} className="rounded-2xl border border-border-subtle bg-card p-4 shadow-xs space-y-2 text-xs">
                <p className="font-bold uppercase tracking-wide text-[11px] text-primary">
                  {mod} ({list.length})
                </p>
                <div className="divide-y divide-border-subtle">
                  {list.map((item) => (
                    <div key={item.id} className="py-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono font-bold text-foreground">{item.slug}</span>
                        {item.isSensitiveFinancialOrCost && (
                          <span className="rounded bg-warning-subtle px-1.5 py-0.5 text-[10px] font-bold text-warning">
                            Sensitive
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-muted-foreground">{item.description}</p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "ROLES" && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {initialData.roleTemplates.map((r) => (
            <div key={r.roleType} className="rounded-2xl border border-border-subtle bg-card p-4 shadow-xs text-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-mono font-bold text-foreground">{r.roleType}</span>
                <span className="rounded-full bg-card-subtle px-2.5 py-0.5 font-mono text-[11px] font-semibold">
                  {r.permissions.length} perms
                </span>
              </div>
              <div className="flex flex-wrap gap-1">
                {r.permissions.map((slug) => (
                  <span key={slug} className="rounded-md border border-border-subtle bg-card-subtle px-2 py-0.5 font-mono text-[10px] text-foreground">
                    {slug}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
